/**
 * Word-level benchmark for the card-naming checks, across Kannada, Hindi, Tamil, Telugu and Marathi
 * (docs/BENCHMARK.md). The photo set has one Indian scene and two languages, so this runs the real
 * back-translation check (`backTranslateCheck`: loanword list, gloss, everyday-noun re-prompt) over
 * bench/words/word-pairs.json with real Nova Lite calls, and compares it with the Step 14 logic
 * (gloss every word, flag when the gloss isn't the label) on the same words.
 *
 *   npx tsx scripts/bench-words.ts --dry     count words and calls, no AWS calls
 *   npx tsx scripts/bench-words.ts           run it (AWS_PROFILE / credentials with Bedrock access, us-east-1)
 *
 * The reference is the author's own list, NOT a native-speaker review: it says which words are
 * traps (a real word in the wrong sense) and which are valid. Words go through in groups of 8 per
 * language, like the cards of one scene. Writes bench/results/words-v3.json and the table between
 * <!-- words --> markers in docs/BENCHMARK.md. Calls here go straight to Bedrock, so they don't
 * touch any parent's ai_quota; the app's calls do (see handler.ts).
 */
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import {
  backTranslateCheck,
  sameThing,
  type Suggestion,
} from '../functions/bol/src/makeCards/logic';
import { isLoanword } from '../functions/bol/src/makeCards/loanwords';
import { askEverydayWords, askGlosses, type Usage } from '../functions/bol/src/makeCards/nova';
import { PRICE } from './bench-metrics';

type Kind = 'trap' | 'native' | 'loan' | 'heldout';
type Item = { lang: 'kn' | 'hi' | 'ta' | 'te' | 'mr'; kind: Kind; label: string; word: string };
const items: Item[] = JSON.parse(readFileSync('bench/words/word-pairs.json', 'utf8')).items;
const LANGS = ['kn', 'hi', 'ta', 'te', 'mr'] as const;
const GROUP = 8;

const groups = LANGS.flatMap((lang) => {
  const mine = items.filter((i) => i.lang === lang);
  const n = Math.ceil(mine.length / GROUP);
  // Interleave, so each group mixes traps and valid words like a real scene.
  return Array.from({ length: n }, (_, g) => mine.filter((_, i) => i % n === g));
});
console.log(
  `${items.length} words in ${groups.length} scene-sized groups: ${items.filter((i) => i.kind === 'trap').length} traps, ${items.filter((i) => i.kind !== 'trap').length} valid.`,
);
if (process.argv.includes('--dry')) process.exit(0);

const bedrock = new BedrockRuntimeClient({ region: 'us-east-1' });
type Tokens = { calls: number; input: number; output: number };
const sum = (t: Tokens, u: Usage) => {
  t.calls++;
  t.input += u.inputTokens ?? 0;
  t.output += u.outputTokens ?? 0;
};
const usd = (t: Tokens) => t.input * PRICE.novaIn + t.output * PRICE.novaOut;
const before: Tokens = { calls: 0, input: 0, output: 0 };
const after: Tokens = { calls: 0, input: 0, output: 0 };

type Out = Item & {
  onList: boolean;
  before: boolean;
  after: boolean;
  gloss: string;
  /** The everyday word the re-prompt returned (only for words that reached it). */
  everyday?: string;
};
const results: Out[] = [];
for (const g of groups) {
  const cards: Suggestion[] = g.map((i) => ({
    box: { left: 0, top: 0, width: 0.1, height: 0.1 },
    label: i.label,
    labelLocal: i.word,
    category: 'things',
    confidence: 0.9,
  }));
  const lang = g[0].lang;
  // Step 14: gloss every word; flag when the gloss isn't the English label.
  const { glosses, usage } = await askGlosses(
    bedrock,
    g.map((i) => i.word),
    lang,
  );
  sum(before, usage);
  // Step 15: the shipped check, with the same Nova callers the API uses.
  const afterGloss = new Map<string, string>();
  const everyday = new Map<string, string>();
  const out = await backTranslateCheck(
    cards,
    lang,
    async (words) => {
      const r = await askGlosses(bedrock, words, lang);
      sum(after, r.usage);
      words.forEach((w, k) => afterGloss.set(w, r.glosses[k]));
      return r.glosses;
    },
    async (objects) => {
      const r = await askEverydayWords(bedrock, objects, lang);
      sum(after, r.usage);
      // The objects are the doubted cards, in order: remember which word each list answered.
      const doubted = g.filter(
        (i) =>
          i.word &&
          !isLoanword(i.word, i.label, lang) &&
          afterGloss.has(i.word) &&
          !sameThing(afterGloss.get(i.word)!, i.label),
      );
      doubted.forEach((d, k) => everyday.set(d.word, r.words[k] ?? ''));
      return r.words;
    },
  );
  g.forEach((i, k) =>
    results.push({
      ...i,
      onList: isLoanword(i.word, i.label, i.lang),
      before: !sameThing(glosses[k] ?? '', i.label),
      after: !!out[k].doubtful,
      gloss: afterGloss.get(i.word) ?? glosses[k] ?? '',
      everyday: everyday.get(i.word),
    }),
  );
}

type Rate = { hit: number; of: number };
const rate = (rows: Out[], key: 'before' | 'after', want: (r: Out) => boolean): Rate => ({
  hit: rows.filter((r) => want(r) && r[key]).length,
  of: rows.filter(want).length,
});
const pct = (r: Rate) => (r.of ? `${((100 * r.hit) / r.of).toFixed(1)}%` : 'n/a');
const cell = (r: Rate) => `${r.hit}/${r.of} (${pct(r)})`;
const trap = (r: Out) => r.kind === 'trap';
const valid = (r: Out) => r.kind !== 'trap';
const lines: string[] = [
  '| Language | Wrong-meaning catch, Step 14 | Wrong-meaning catch, Step 15 | Valid-word false-flag, Step 14 | Valid-word false-flag, Step 15 |',
  '|---|---|---|---|---|',
];
for (const lang of [...LANGS, 'all'] as const) {
  const rows = lang === 'all' ? results : results.filter((r) => r.lang === lang);
  lines.push(
    `| ${lang === 'all' ? '**All five**' : lang} | ${cell(rate(rows, 'before', trap))} | ${cell(rate(rows, 'after', trap))} | ${cell(rate(rows, 'before', valid))} | ${cell(rate(rows, 'after', valid))} |`,
  );
}
const kinds = (['native', 'loan', 'heldout'] as const).map((k) => {
  const w = (r: Out) => r.kind === k;
  return `| ${k === 'native' ? 'Native word' : k === 'loan' ? 'Loanword on the list' : 'Loanword not on the list'} | ${cell(rate(results, 'before', w))} | ${cell(rate(results, 'after', w))} |`;
});
const missed = results
  .filter((r) => trap(r) && !r.after)
  .map((r) => `${r.lang} ${r.label}/${r.word}`);
const falseFlags = results
  .filter((r) => valid(r) && r.after)
  .map((r) => `${r.lang} ${r.kind} ${r.label}/${r.word}`);
const perScene = (t: Tokens) => (groups.length ? usd(t) / groups.length : 0);
const table = [
  ...lines,
  '',
  '| Valid words by kind | False-flag, Step 14 | False-flag, Step 15 |',
  '|---|---|---|',
  ...kinds,
  '',
  `Words: ${results.length} (${results.filter(trap).length} traps, ${results.filter(valid).length} valid) in ${groups.length} scene-sized groups. Reference: the author's list in \`bench/words/word-pairs.json\`, not a native-speaker review.`,
  `Traps not caught in Step 15: ${missed.length ? missed.join('; ') : 'none'}.`,
  `Valid words flagged in Step 15: ${falseFlags.length ? falseFlags.join('; ') : 'none'}.`,
  `Nova Lite calls and exact cost (token counts from Bedrock, published prices): Step 14 logic ${before.calls} calls, $${usd(before).toFixed(6)} ($${perScene(before).toFixed(6)} a scene); Step 15 logic ${after.calls} calls, $${usd(after).toFixed(6)} ($${perScene(after).toFixed(6)} a scene); extra per scene $${(perScene(after) - perScene(before)).toFixed(6)}.`,
].join('\n');
console.log(table);
mkdirSync('bench/results', { recursive: true });
writeFileSync(
  'bench/results/words-v3.json',
  JSON.stringify({ date: new Date().toISOString(), before, after, results }, null, 1),
);
const doc = readFileSync('docs/BENCHMARK.md', 'utf8');
const re = /<!-- words -->[\s\S]*?<!-- \/words -->/;
if (re.test(doc)) {
  writeFileSync(
    'docs/BENCHMARK.md',
    doc.replace(re, () => `<!-- words -->\n${table}\n<!-- /words -->`),
  );
  console.log('Updated docs/BENCHMARK.md');
} else console.log('docs/BENCHMARK.md has no <!-- words --> block: table printed only.');
