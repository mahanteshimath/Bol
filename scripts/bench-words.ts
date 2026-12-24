/**
 * Word-level benchmark for the card-naming checks across Kannada, Hindi, Tamil, Telugu and Marathi
 * (docs/BENCHMARK.md). The photo set has one Indian scene and two languages, so this runs the real
 * word checks with real Nova Lite calls on two lists of words:
 *
 *   bench/words/word-pairs.json     80 words, the development set (the loanword list was written
 *                                   after seeing its first results)
 *   bench/words/heldout-pairs.json  50 words on 8 labels that are NOT in the lexicon
 *
 * and compares three versions of the check on the same words:
 *   Step 14   gloss every word, flag when the gloss isn't the label
 *   Step 15   + everyday-loanword list + one-word re-prompt (lexicon off)
 *   Step 15C  + the household lexicon (replace a word it knows is wrong) + English fallback
 *   Step 15D  + Amazon Translate as a second reader of the home word (either reader may accept it)
 *
 *   npx tsx scripts/bench-words.ts --dry     count words and calls, no AWS calls
 *   npx tsx scripts/bench-words.ts           run it (AWS_PROFILE / credentials with Bedrock access, us-east-1)
 *
 * The reference is the author's own lists, NOT a native-speaker review. Words go through in groups
 * of 8 per language, like the cards of one scene. One outcome per word:
 *   trap   handled = the card was flagged, or its word was replaced or blanked (left on the card =
 *          flagged only); a trap that is neither is an ESCAPE
 *   valid  kept = unflagged and unchanged; changed = unflagged but replaced by the lexicon word
 *          (still a valid word); false alarm = flagged, and in Step 15C also shown in English
 *   accuracy = (traps handled + valid kept + valid changed) ÷ all words
 * Writes bench/results/words-v4.json and the tables between <!-- words --> markers in
 * docs/BENCHMARK.md. Calls here go straight to Bedrock, so they don't touch any parent's ai_quota.
 */
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { TranslateClient } from '@aws-sdk/client-translate';
import {
  backTranslateCheck,
  checkScript,
  sameThing,
  type Suggestion,
} from '../functions/bol/src/makeCards/logic';
import {
  askEverydayWords,
  askGlosses,
  askTranslateGlosses,
  type Usage,
} from '../functions/bol/src/makeCards/nova';
import { PRICE } from './bench-metrics';

type Item = { lang: 'kn' | 'hi' | 'ta' | 'te' | 'mr'; kind: string; label: string; word: string };
const SETS = {
  development: JSON.parse(readFileSync('bench/words/word-pairs.json', 'utf8')).items as Item[],
  'held-out': JSON.parse(readFileSync('bench/words/heldout-pairs.json', 'utf8')).items as Item[],
};
const LANGS = ['kn', 'hi', 'ta', 'te', 'mr'] as const;
const VERSIONS = ['Step 14', 'Step 15', 'Step 15C', 'Step 15D'] as const;
type Version = (typeof VERSIONS)[number];
const GROUP = 8;
const isTrap = (i: Item) => i.kind === 'trap';

const groupsOf = (items: Item[]) =>
  LANGS.flatMap((lang) => {
    const mine = items.filter((i) => i.lang === lang);
    const n = Math.ceil(mine.length / GROUP);
    // Interleave, so each group mixes traps and valid words like a real scene.
    return Array.from({ length: n }, (_, g) => mine.filter((_, i) => i % n === g));
  });
for (const [name, items] of Object.entries(SETS))
  console.log(
    `${name}: ${items.length} words in ${groupsOf(items).length} groups: ${items.filter(isTrap).length} traps, ${items.filter((i) => !isTrap(i)).length} valid.`,
  );
if (process.argv.includes('--dry')) process.exit(0);

const bedrock = new BedrockRuntimeClient({ region: 'us-east-1' });
const translateClient = new TranslateClient({ region: 'us-east-1' });
// Amazon Translate list price, $15 per million characters (confirm on the pricing page).
const TRANSLATE_PER_CHAR = 15 / 1_000_000;
type Tokens = { calls: number; failed: number; input: number; output: number; chars: number };
const fresh = (): Tokens => ({ calls: 0, failed: 0, input: 0, output: 0, chars: 0 });
const tokens: Record<Version, Tokens> = {
  'Step 14': fresh(),
  'Step 15': fresh(),
  'Step 15C': fresh(),
  'Step 15D': fresh(),
};
const add = (t: Tokens, u: Usage) => {
  t.calls++;
  t.input += u.inputTokens ?? 0;
  t.output += u.outputTokens ?? 0;
};
const usd = (t: Tokens) =>
  t.input * PRICE.novaIn + t.output * PRICE.novaOut + t.chars * TRANSLATE_PER_CHAR;

type Final = { word: string; doubtful: boolean };
type Row = Item & Record<Version, Final>;
const run = async (items: Item[]) => {
  const rows: Row[] = [];
  const groups = groupsOf(items);
  for (const g of groups) {
    const lang = g[0].lang;
    const cards: Suggestion[] = g.map((i) => ({
      box: { left: 0, top: 0, width: 0.1, height: 0.1 },
      label: i.label,
      labelLocal: i.word,
      category: 'things',
      confidence: 0.9,
    }));
    const { glosses, usage } = await askGlosses(
      bedrock,
      g.map((i) => i.word),
      lang,
    );
    add(tokens['Step 14'], usage);
    const via = (v: Version) => ({
      translate: async (words: string[]) => {
        try {
          const r = await askGlosses(bedrock, words, lang);
          add(tokens[v], r.usage);
          return r.glosses;
        } catch {
          tokens[v].failed++; // As in the API: the call fails, the scan is given back, the check is skipped.
          return undefined;
        }
      },
      // Amazon Translate, asked only about the words Nova doubted.
      second: async (words: string[]) => {
        try {
          const r = await askTranslateGlosses(translateClient, words, lang);
          tokens[v].chars += r.characters;
          return r.glosses;
        } catch {
          tokens[v].failed++;
          return undefined;
        }
      },
      suggest: async (objects: string[]) => {
        try {
          const r = await askEverydayWords(bedrock, objects, lang);
          add(tokens[v], r.usage);
          return r.words;
        } catch {
          tokens[v].failed++;
          return undefined;
        }
      },
    });
    const s15 = await backTranslateCheck(
      cards,
      lang,
      via('Step 15').translate,
      via('Step 15').suggest,
      {
        lexicon: false,
      },
    );
    const s15c = checkScript(
      await backTranslateCheck(cards, lang, via('Step 15C').translate, via('Step 15C').suggest),
      lang,
    );
    const s15d = checkScript(
      await backTranslateCheck(cards, lang, via('Step 15D').translate, via('Step 15D').suggest, {
        second: via('Step 15D').second,
      }),
      lang,
    );
    g.forEach((i, k) =>
      rows.push({
        ...i,
        'Step 14': { word: i.word, doubtful: !sameThing(glosses[k] ?? '', i.label) },
        'Step 15': { word: s15[k].labelLocal, doubtful: !!s15[k].doubtful },
        'Step 15C': { word: s15c[k].labelLocal, doubtful: !!s15c[k].doubtful },
        'Step 15D': { word: s15d[k].labelLocal, doubtful: !!s15d[k].doubtful },
      }),
    );
  }
  return { rows, groups: groups.length };
};

const outcome = (r: Row, v: Version) => {
  const f = r[v];
  const changed = f.word !== r.word;
  if (isTrap(r))
    return f.doubtful || changed ? (changed ? 'trap fixed' : 'trap flagged') : 'ESCAPE';
  if (f.doubtful) return 'false alarm';
  return changed ? 'valid changed' : 'valid kept';
};
const count = (rows: Row[], v: Version, o: string) =>
  rows.filter((r) => outcome(r, v) === o).length;
const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}%` : 'n/a');

const blocks: string[] = [];
const saved: Record<string, unknown> = { date: new Date().toISOString() };
for (const [name, items] of Object.entries(SETS)) {
  for (const v of VERSIONS) tokens[v] = fresh();
  const { rows, groups } = await run(items);
  saved[name] = { rows, tokens: structuredClone(tokens), groups };
  const traps = rows.filter(isTrap).length;
  const valid = rows.length - traps;
  // What the child ends up seeing in the home language: a correct word, a wrong word (the trap word
  // is still on the card, flagged or not), or English (the word was blanked).
  const shown = (v: Version) => {
    const hidden = rows.filter((r) => r[v].word === '').length;
    const wrong = rows.filter((r) => isTrap(r) && r[v].word === r.word).length;
    return { hidden, wrongShown: wrong, rightShown: rows.length - hidden - wrong };
  };
  const cell = (v: Version) => {
    const fixed = count(rows, v, 'trap fixed');
    const flagged = count(rows, v, 'trap flagged');
    const esc = count(rows, v, 'ESCAPE');
    const kept = count(rows, v, 'valid kept');
    const chg = count(rows, v, 'valid changed');
    const fa = count(rows, v, 'false alarm');
    const acc = fixed + flagged + kept + chg;
    return { fixed, flagged, esc, kept, chg, fa, acc, ...shown(v) };
  };
  const c = Object.fromEntries(VERSIONS.map((v) => [v, cell(v)])) as Record<
    Version,
    ReturnType<typeof cell>
  >;
  const line = (label: string, f: (x: ReturnType<typeof cell>) => string) =>
    `| ${label} | ${VERSIONS.map((v) => f(c[v])).join(' | ')} |`;
  const perScene = (v: Version) => (groups ? usd(tokens[v]) / groups : 0);
  const left = (v: Version) =>
    rows.filter((r) => isTrap(r) && r[v].word === r.word && r[v].doubtful).length;
  blocks.push(
    [
      `**${name} set: ${rows.length} words (${traps} traps, ${valid} valid), five languages, ${groups} scene-sized groups**`,
      '',
      `| Outcome | ${VERSIONS.join(' | ')} |`,
      '|---|---|---|---|---|',
      line(
        '**Accuracy** (traps handled + valid kept or changed) ÷ all',
        (x) => `**${pct(x.acc, rows.length)}** (${x.acc}/${rows.length})`,
      ),
      line(
        'Traps handled',
        (x) => `${x.fixed + x.flagged}/${traps} (${pct(x.fixed + x.flagged, traps)})`,
      ),
      line('… replaced by the right word or shown in English', (x) => String(x.fixed)),
      line('… flagged only (the wrong word stays on the card)', (x) => String(x.flagged)),
      line('Traps that escaped (wrong word, no flag)', (x) => String(x.esc)),
      line(
        '**Shown-word accuracy** (correct home words ÷ home words shown)',
        (x) =>
          `**${pct(x.rightShown, x.rightShown + x.wrongShown)}** (${x.rightShown}/${x.rightShown + x.wrongShown})`,
      ),
      line(
        'Native coverage (correct home word shown ÷ all words)',
        (x) => `${pct(x.rightShown, rows.length)} (${x.rightShown}/${rows.length})`,
      ),
      line('Shown in English instead', (x) => String(x.hidden)),
      line('Valid words kept as they were', (x) => `${x.kept}/${valid}`),
      line('Valid words swapped for the lexicon word', (x) => String(x.chg)),
      line(
        'False alarms (valid word flagged; Step 15C shows English)',
        (x) => `${x.fa}/${valid} (${pct(x.fa, valid)})`,
      ),
      `| Wrong word still on a flagged card | ${VERSIONS.map((v) => left(v)).join(' | ')} |`,
      `| Nova Lite calls, exact cost a scene | ${VERSIONS.map((v) => `${tokens[v].calls} (${tokens[v].failed} unparsed), ${perScene(v).toFixed(6)}`).join(' | ')} |`,
      '',
      `Missed or false-alarmed in Step 15C: ${
        rows
          .filter((r) => ['ESCAPE', 'false alarm'].includes(outcome(r, 'Step 15C')))
          .map((r) => `${r.lang} ${outcome(r, 'Step 15C')} ${r.label}/${r.word}`)
          .join('; ') || 'none'
      }.`,
    ].join('\n'),
  );
}
const table = [
  ...blocks,
  '',
  "References: the author's own word lists in `bench/words/`, not a native-speaker review. Step 14 and Step 15 only flag (the word stays on the card); Step 15C and 15D also replace a word the lexicon knows is wrong and fall back to English. The development set was used while the lexicon was written, so only the held-out set is a fair test.",
].join('\n\n');
console.log(table);
mkdirSync('bench/results', { recursive: true });
writeFileSync('bench/results/words-v4.json', JSON.stringify(saved, null, 1));
const doc = readFileSync('docs/BENCHMARK.md', 'utf8');
const re = /<!-- words -->[\s\S]*?<!-- \/words -->/;
if (re.test(doc)) {
  writeFileSync(
    'docs/BENCHMARK.md',
    doc.replace(re, () => `<!-- words -->\n${table}\n<!-- /words -->`),
  );
  console.log('Updated docs/BENCHMARK.md');
} else console.log('docs/BENCHMARK.md has no <!-- words --> block: table printed only.');
