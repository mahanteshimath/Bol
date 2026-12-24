/**
 * Numbers for docs/BENCHMARK.md from a saved run (bench/results/raw*.json), shared by
 * scripts/bench-cards.ts. Nothing here calls AWS except `readCost`, which only reads CloudWatch logs.
 *
 * The reference for "wrong" and "right" words is bench/CARD_REVIEW_PRECHECK.csv: an AI pre-check, NOT
 * a native-speaker review (see bench/SELFCHECK_V2.md). Cards without a row in it are not counted
 * and are listed as unreferenced.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { inScript } from '../functions/bol/src/makeCards/logic';
import { isLoanword, normalizeWord } from '../functions/bol/src/makeCards/loanwords';
import { parseCsv, percentile } from './bench-score';

export type BenchCard = { label: string; labelLocal: string; doubtful?: boolean };
export type BenchRun = { seconds: number; error?: string; cards: BenchCard[] };
export type BenchScene = {
  file: string;
  category: string;
  region?: string;
  hi: BenchRun;
  kn: BenchRun;
};
export type Cost = {
  events: number;
  sceneEvents: number;
  benchDetectLabels: number;
  inputTokens: number;
  outputTokens: number;
  /** Nova tokens of the back-translation and re-prompt calls only (the "verification" cost). */
  verifyInputTokens: number;
  verifyOutputTokens: number;
  checkTokensLogged: boolean;
  usd: { rekognition: number; nova: number; total: number; verifyPerScene: number };
};
export type BenchRaw = {
  date: string;
  startedAt?: string;
  api?: string;
  scenes: BenchScene[];
  cost?: Cost;
};
export type Rate = { hit: number; of: number };

// Published us-east-1 prices (docs/COST.md).
export const PRICE = { detectLabels: 0.001, novaIn: 0.00006 / 1000, novaOut: 0.00024 / 1000 };

const yn = (v = '') => (/^y/i.test(v.trim()) ? true : /^n/i.test(v.trim()) ? false : undefined);
const COLS = {
  hi: { word: 'hindi', right: 'Hindi name correct (y/n)', fix: 'suggested Hindi' },
  kn: { word: 'kannada', right: 'Kannada name correct (y/n)', fix: 'suggested Kannada' },
} as const;
type Lang = keyof typeof COLS;
const same = (a = '', b = '') => !!normalizeWord(a) && normalizeWord(a) === normalizeWord(b);

export type Summary = {
  scenes: number;
  indianScenes: number;
  cards: { hi: number; kn: number };
  cardsPerScene: { hi: number; kn: number };
  seconds: { median: number; p90: number };
  errors: number;
  script: Rate;
  meaning: Rate;
  meaningByLang: Record<Lang, Rate>;
  validFalseFlag: Rate;
  validFalseFlagByLang: Record<Lang, Rate>;
  loanwordFalseFlag: Rate;
  unreferenced: string[];
  cost?: Cost;
};

const rate = (): Rate => ({ hit: 0, of: 0 });
export const pct = (r: Rate) => (r.of ? `${((100 * r.hit) / r.of).toFixed(1)}%` : 'n/a');
export const frac = (r: Rate) => `${r.hit}/${r.of}`;

/** Scores one run against the pre-check. */
export function summarize(raw: BenchRaw, precheck: Record<string, string>[]): Summary {
  const out: Summary = {
    scenes: raw.scenes.length,
    indianScenes: raw.scenes.filter((s) => s.region === 'india').length,
    cards: { hi: 0, kn: 0 },
    cardsPerScene: { hi: 0, kn: 0 },
    seconds: { median: NaN, p90: NaN },
    errors: 0,
    script: rate(),
    meaning: rate(),
    meaningByLang: { hi: rate(), kn: rate() },
    validFalseFlag: rate(),
    validFalseFlagByLang: { hi: rate(), kn: rate() },
    loanwordFalseFlag: rate(),
    unreferenced: [],
    cost: raw.cost,
  };
  for (const s of raw.scenes) {
    for (const lang of ['hi', 'kn'] as const) {
      const run = s[lang];
      if (run.error) out.errors++;
      out.cards[lang] += run.cards.length;
      const col = COLS[lang];
      const rows = precheck.filter((r) => r.file === s.file);
      for (const c of run.cards) {
        const flagged = !!c.doubtful;
        if (!inScript(c.labelLocal, lang)) {
          out.script.of++;
          if (flagged) out.script.hit++;
          continue;
        }
        const row = rows.find((r) => same(r[col.word], c.labelLocal));
        const fixed = rows.find((r) => same(r[col.fix], c.labelLocal) && r.english === c.label);
        const right = row ? yn(row[col.right]) : fixed ? true : undefined;
        if (right === undefined) {
          out.unreferenced.push(`${s.file} ${lang} ${c.label}/${c.labelLocal || '(empty)'}`);
        } else if (!right) {
          out.meaning.of++;
          out.meaningByLang[lang].of++;
          if (flagged) {
            out.meaning.hit++;
            out.meaningByLang[lang].hit++;
          }
        } else {
          out.validFalseFlag.of++;
          out.validFalseFlagByLang[lang].of++;
          if (flagged) {
            out.validFalseFlag.hit++;
            out.validFalseFlagByLang[lang].hit++;
          }
          if (isLoanword(c.labelLocal, c.label, lang)) {
            out.loanwordFalseFlag.of++;
            if (flagged) out.loanwordFalseFlag.hit++;
          }
        }
      }
    }
  }
  const secs = raw.scenes.map((s) => s.hi.seconds).filter((x) => Number.isFinite(x));
  out.seconds = { median: percentile(secs, 50), p90: percentile(secs, 90) };
  out.cardsPerScene = {
    hi: out.scenes ? out.cards.hi / out.scenes : 0,
    kn: out.scenes ? out.cards.kn / out.scenes : 0,
  };
  return out;
}

export const loadPrecheck = (path = 'bench/CARD_REVIEW_PRECHECK.csv') =>
  parseCsv(readFileSync(path, 'utf8'));

/** CloudWatch `makeCards` events of the API between two instants (the function's own token log). */
export function readCost(
  env: string,
  from: Date,
  to: Date,
  benchDetectLabels: number,
  scenes: number,
  events?: unknown[],
): Cost {
  const lines =
    events ??
    (() => {
      const mins = Math.ceil((Date.now() - from.getTime()) / 60000) + 5;
      const r = spawnSync(
        'aws',
        ['amplifygen3', 'logs', 'get', '-e', env, '--since', `${mins}m`, '--filter', 'makeCards'],
        { encoding: 'utf8', shell: true, maxBuffer: 64 * 1024 * 1024 },
      );
      if (r.status !== 0) throw new Error(`logs get failed: ${r.stderr}`);
      return r.stdout.split(/\r?\n/).filter(Boolean);
    })();
  type Tok = { inputTokens?: number; outputTokens?: number } | undefined;
  const cost: Cost = {
    events: 0,
    sceneEvents: 0,
    benchDetectLabels,
    inputTokens: 0,
    outputTokens: 0,
    verifyInputTokens: 0,
    verifyOutputTokens: 0,
    checkTokensLogged: false,
    usd: { rekognition: 0, nova: 0, total: 0, verifyPerScene: 0 },
  };
  for (const line of lines) {
    try {
      const entry = typeof line === 'string' ? JSON.parse(line) : (line as Record<string, string>);
      const t = new Date(entry.timestamp as string);
      if (t < from || t > to) continue;
      const m = JSON.parse(entry.message as string) as {
        event?: string;
        mode?: string;
        tokens?: Tok;
        glossTokens?: Tok;
        nounTokens?: Tok;
        checkTokens?: Tok;
      };
      if (m.event !== 'makeCards') continue;
      cost.events++;
      if (m.mode === 'scene') cost.sceneEvents++;
      if (m.checkTokens) cost.checkTokensLogged = true;
      for (const x of [m.tokens, m.glossTokens, m.nounTokens, m.checkTokens]) {
        cost.inputTokens += x?.inputTokens ?? 0;
        cost.outputTokens += x?.outputTokens ?? 0;
      }
      for (const x of [m.glossTokens, m.nounTokens]) {
        cost.verifyInputTokens += x?.inputTokens ?? 0;
        cost.verifyOutputTokens += x?.outputTokens ?? 0;
      }
    } catch {
      /* not a makeCards line */
    }
  }
  const rekognition = (cost.sceneEvents + benchDetectLabels) * PRICE.detectLabels;
  const nova = cost.inputTokens * PRICE.novaIn + cost.outputTokens * PRICE.novaOut;
  const verify = cost.verifyInputTokens * PRICE.novaIn + cost.verifyOutputTokens * PRICE.novaOut;
  cost.usd = {
    rekognition,
    nova,
    total: rekognition + nova,
    verifyPerScene: cost.events ? verify / cost.events : 0,
  };
  void scenes;
  return cost;
}

const usd = (x: number, d = 4) => `$${x.toFixed(d)}`;
const num = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');

/** The Step 14 (before) vs Step 15 (after) table for docs/BENCHMARK.md. */
export function comparisonTable(before: Summary, after: Summary) {
  const cost = (s: Summary) =>
    s.cost
      ? `${usd(s.cost.usd.total)}${s.cost.checkTokensLogged ? '' : ' (excl. self-check tokens, not logged then)'}`
      : 'not recorded';
  const verify = (s: Summary) => (s.cost ? usd(s.cost.usd.verifyPerScene, 6) : 'not recorded');
  const row = (name: string, b: string, a: string) => `| ${name} | ${b} | ${a} |`;
  const meaning = (s: Summary) => `${pct(s.meaning)} (${frac(s.meaning)})`;
  const valid = (s: Summary) => `${pct(s.validFalseFlag)} (${frac(s.validFalseFlag)})`;
  const loan = (s: Summary) =>
    s.loanwordFalseFlag.of
      ? `${pct(s.loanwordFalseFlag)} (${frac(s.loanwordFalseFlag)})`
      : 'none in set';
  return [
    '| Measure | Step 14 (before) | Step 15 (after) |',
    '|---|---|---|',
    row('Total scenes', String(before.scenes), String(after.scenes)),
    row('Indian household scenes', String(before.indianScenes), String(after.indianScenes)),
    row(
      'Cards suggested (Hindi run / Kannada run)',
      `${before.cards.hi} / ${before.cards.kn}`,
      `${after.cards.hi} / ${after.cards.kn}`,
    ),
    row(
      'Cards per scene (Hindi / Kannada)',
      `${num(before.cardsPerScene.hi)} / ${num(before.cardsPerScene.kn)}`,
      `${num(after.cardsPerScene.hi)} / ${num(after.cardsPerScene.kn)}`,
    ),
    row(
      'Latency, upload to suggestions: median / p90 (s)',
      `${num(before.seconds.median)} / ${num(before.seconds.p90)}`,
      `${num(after.seconds.median)} / ${num(after.seconds.p90)}`,
    ),
    row('Exact cost of the run (USD, from logs and call counts)', cost(before), cost(after)),
    row('Verification cost per scene (gloss + re-prompt tokens)', verify(before), verify(after)),
    row(
      'Script-error catch (wrong or Romanized script)',
      `${pct(before.script)} (${frac(before.script)})`,
      `${pct(after.script)} (${frac(after.script)})`,
    ),
    row('Wrong-meaning catch (all Indian-language cards)', meaning(before), meaning(after)),
    row(
      '… Hindi / Kannada',
      `${frac(before.meaningByLang.hi)} / ${frac(before.meaningByLang.kn)}`,
      `${frac(after.meaningByLang.hi)} / ${frac(after.meaningByLang.kn)}`,
    ),
    row(
      'Valid-card false-flag (every baseline false flag was a loanword)',
      valid(before),
      valid(after),
    ),
    row(
      '… Hindi / Kannada (Step 14 measured Kannada at 4/16)',
      `${frac(before.validFalseFlagByLang.hi)} / ${frac(before.validFalseFlagByLang.kn)}`,
      `${frac(after.validFalseFlagByLang.hi)} / ${frac(after.validFalseFlagByLang.kn)}`,
    ),
    row('… of which words on the loanword list', loan(before), loan(after)),
  ].join('\n');
}
