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

export type BenchCard = {
  label: string;
  labelLocal: string;
  doubtful?: boolean;
  /** The model's home word, when Bol replaced it (lexicon) or blanked it (English fallback). */
  replaced?: string;
  wordNote?: 'fixed' | 'english';
};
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
  /** Characters sent to Amazon Translate (the second reader), from the function log. */
  translateChars: number;
  usd: {
    rekognition: number;
    nova: number;
    translate: number;
    total: number;
    verifyPerScene: number;
  };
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
export const PRICE = {
  detectLabels: 0.001,
  novaIn: 0.00006 / 1000,
  novaOut: 0.00024 / 1000,
  // Amazon Translate list price as recalled, $15 per million characters: confirm on the pricing page.
  translateChar: 15 / 1_000_000,
};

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
  /** Home words shown on cards that are correct, of all home words shown (blanked words are not shown). */
  shownAccuracy: Rate;
  /** Cards that fell back to English. */
  english: number;
  /** Valid words Bol replaced by a lexicon word. */
  validFixed: number;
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
    shownAccuracy: rate(),
    english: 0,
    validFixed: 0,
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
        // The model's own word is what the pre-check judged; Bol may have swapped or blanked it since.
        const original = c.replaced ?? c.labelLocal;
        const handled = !!c.doubtful || !!c.wordNote;
        const showsWrong = !c.wordNote; // a wrong word is only gone if it was replaced or blanked
        if (c.wordNote === 'english') out.english++;
        const shown = (right: boolean) => {
          if (c.wordNote === 'english') return;
          out.shownAccuracy.of++;
          if (right) out.shownAccuracy.hit++;
        };
        if (!inScript(original, lang)) {
          out.script.of++;
          if (handled) out.script.hit++;
          shown(!showsWrong);
          continue;
        }
        const row = rows.find((r) => same(r[col.word], original));
        const fixed = rows.find((r) => same(r[col.fix], original) && r.english === c.label);
        const right = row ? yn(row[col.right]) : fixed ? true : undefined;
        if (right === undefined) {
          out.unreferenced.push(`${s.file} ${lang} ${c.label}/${original || '(empty)'}`);
        } else if (!right) {
          out.meaning.of++;
          out.meaningByLang[lang].of++;
          if (handled) {
            out.meaning.hit++;
            out.meaningByLang[lang].hit++;
          }
          shown(!showsWrong);
        } else {
          // A valid word counts as a false alarm when Bol flagged it or dropped it for English;
          // swapping it for the lexicon's word is not (the card still shows a right word).
          const alarm = !!c.doubtful || c.wordNote === 'english';
          out.validFalseFlag.of++;
          out.validFalseFlagByLang[lang].of++;
          if (alarm) {
            out.validFalseFlag.hit++;
            out.validFalseFlagByLang[lang].hit++;
          }
          if (c.wordNote === 'fixed') out.validFixed++;
          shown(true);
          if (isLoanword(original, c.label, lang)) {
            out.loanwordFalseFlag.of++;
            if (alarm) out.loanwordFalseFlag.hit++;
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
    translateChars: 0,
    usd: { rekognition: 0, nova: 0, translate: 0, total: 0, verifyPerScene: 0 },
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
        translateChars?: number;
      };
      if (m.event !== 'makeCards') continue;
      cost.events++;
      if (m.mode === 'scene') cost.sceneEvents++;
      if (m.checkTokens) cost.checkTokensLogged = true;
      cost.translateChars += m.translateChars ?? 0;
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
  const translate = cost.translateChars * PRICE.translateChar;
  const verify =
    cost.verifyInputTokens * PRICE.novaIn + cost.verifyOutputTokens * PRICE.novaOut + translate;
  cost.usd = {
    rekognition,
    nova,
    translate,
    total: rekognition + nova + translate,
    verifyPerScene: cost.events ? verify / cost.events : 0,
  };
  void scenes;
  return cost;
}

const usd = (x: number, d = 4) => `$${x.toFixed(d)}`;
const num = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');

/** The Step 14 / Step 15 / ... comparison table for docs/BENCHMARK.md: one column per run. */
export function comparisonTable(columns: [name: string, s: Summary][]) {
  const cost = (s: Summary) =>
    s.cost
      ? `${usd(s.cost.usd.total)}${s.cost.checkTokensLogged ? '' : ' (excl. self-check tokens, not logged then)'}`
      : 'not recorded';
  const verify = (s: Summary) => (s.cost ? usd(s.cost.usd.verifyPerScene, 6) : 'not recorded');
  const row = (name: string, f: (s: Summary) => string) =>
    `| ${name} | ${columns.map(([, s]) => f(s)).join(' | ')} |`;
  const r = (x: Rate) => `${pct(x)} (${frac(x)})`;
  return [
    `| Measure | ${columns.map(([n]) => n).join(' | ')} |`,
    `|---|${columns.map(() => '---|').join('')}`,
    row('Total scenes', (s) => String(s.scenes)),
    row('Indian household scenes', (s) => String(s.indianScenes)),
    row('Cards suggested (Hindi run / Kannada run)', (s) => `${s.cards.hi} / ${s.cards.kn}`),
    row(
      'Cards per scene (Hindi / Kannada)',
      (s) => `${num(s.cardsPerScene.hi)} / ${num(s.cardsPerScene.kn)}`,
    ),
    row(
      'Latency, upload to suggestions: median / p90 (s)',
      (s) => `${num(s.seconds.median)} / ${num(s.seconds.p90)}`,
    ),
    row('Exact cost of the run (USD, from logs and call counts)', cost),
    row('Verification cost per scene (read-back + re-prompt tokens)', verify),
    row('Script-error catch (wrong or Romanized script)', (s) => r(s.script)),
    row('Wrong-meaning catch (all Indian-language cards)', (s) => r(s.meaning)),
    row('… Hindi / Kannada', (s) => `${frac(s.meaningByLang.hi)} / ${frac(s.meaningByLang.kn)}`),
    row('Valid-card false alarm (flagged, or dropped for English)', (s) => r(s.validFalseFlag)),
    row(
      '… Hindi / Kannada (Step 14 measured Kannada at 4/16)',
      (s) => `${frac(s.validFalseFlagByLang.hi)} / ${frac(s.validFalseFlagByLang.kn)}`,
    ),
    row('Shown-word accuracy (correct home words ÷ home words shown)', (s) => r(s.shownAccuracy)),
    row('Cards that fell back to English', (s) => String(s.english)),
    row('Valid words Bol swapped for the lexicon word', (s) => String(s.validFixed)),
    row('… of which words on the loanword list', (s) =>
      s.loanwordFalseFlag.of ? r(s.loanwordFalseFlag) : 'none in set',
    ),
  ].join('\n');
}
