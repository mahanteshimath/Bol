/**
 * Summarises the native-speaker review of the card checks (docs/BENCHMARK.md).
 *
 *   npx tsx scripts/export-review-summary.ts            print the summary
 *   npx tsx scripts/export-review-summary.ts --write    also update the <!-- review-summary --> block in docs/BENCHMARK.md
 *   npx tsx scripts/export-review-summary.ts path.csv   read another sheet (default bench/review.csv)
 *
 * A row counts only when a reviewer has put their name in the "reviewer" column AND answered at
 * least one of the three y/n columns. Blank cells are "not reviewed yet", never "correct". If no row
 * qualifies, it prints "Pending human review in bench/review.csv" and no numbers: it never fills in
 * zeros. The AI pre-check (bench/CARD_REVIEW_PRECHECK.csv) is not a review and is never read here.
 *
 * For each language (Hindi, Kannada) a card is *wrong* when the reviewer marked its object or its
 * name n, and *right* when both are y (an unanswered object cell is treated as not answered, so
 * the card needs a name answer to count). "Check this word" is the pipeline's flag:
 *   precision           flagged and wrong ÷ flagged
 *   recall              flagged and wrong ÷ wrong     (the wrong cards the flag caught)
 *   wrong-meaning catch flagged ÷ cards whose object is right, word is in the board's script, name is wrong
 *   false-flag          flagged ÷ right cards
 *   loanword false-flag flagged ÷ right cards whose word is an accepted everyday loanword (loanwords.ts)
 *   script-error catch  flagged ÷ cards whose word has a letter outside the board's script
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { inScript } from '../functions/bol/src/makeCards/logic';
import { isLoanword } from '../functions/bol/src/makeCards/loanwords';
import { parseCsv } from './bench-score';

export const PENDING = 'Pending human review in bench/review.csv';
const OBJECT = 'object correct (y/n)';
const NAME = { hi: 'Hindi name correct (y/n)', kn: 'Kannada name correct (y/n)' } as const;
const WORD = { hi: 'hindi', kn: 'kannada' } as const;
const FLAG = { hi: 'check this word (hi)', kn: 'check this word (kn)' } as const;
type Lang = keyof typeof NAME;
type Row = Record<string, string>;
type Rate = { hit: number; of: number };

const yn = (v = '') => (/^y/i.test(v.trim()) ? true : /^n/i.test(v.trim()) ? false : undefined);
const rate = (): Rate => ({ hit: 0, of: 0 });
export const pct = (r: Rate) => (r.of ? `${((100 * r.hit) / r.of).toFixed(1)}%` : 'n/a');
const frac = (r: Rate) => `${r.hit}/${r.of}`;

export type ReviewSummary =
  | { pending: true }
  | {
      pending: false;
      reviewedRows: number;
      reviewers: string[];
      cards: Record<Lang, number>;
      precision: Record<Lang, Rate>;
      recall: Record<Lang, Rate>;
      meaningCatch: Record<Lang, Rate>;
      scriptCatch: Record<Lang, Rate>;
      falseFlag: Record<Lang, Rate>;
      loanwordFalseFlag: Record<Lang, Rate>;
    };

const per = <T>(f: () => T): Record<Lang, T> => ({ hi: f(), kn: f() });

export function reviewSummary(rows: Row[]): ReviewSummary {
  const reviewed = rows.filter(
    (r) => r['reviewer']?.trim() && [OBJECT, NAME.hi, NAME.kn].some((c) => yn(r[c]) !== undefined),
  );
  if (!reviewed.length) return { pending: true };
  const out = {
    pending: false as const,
    reviewedRows: reviewed.length,
    reviewers: [...new Set(reviewed.map((r) => r['reviewer'].trim()))],
    cards: { hi: 0, kn: 0 },
    precision: per(rate),
    recall: per(rate),
    meaningCatch: per(rate),
    scriptCatch: per(rate),
    falseFlag: per(rate),
    loanwordFalseFlag: per(rate),
  };
  for (const r of reviewed)
    for (const lang of ['hi', 'kn'] as const) {
      const word = r[WORD[lang]] ?? '';
      const flagValue = r[FLAG[lang]]?.trim().toLowerCase();
      const name = yn(r[NAME[lang]]);
      if (!word.trim() || !flagValue || name === undefined) continue; // no card here, or not answered
      const object = yn(r[OBJECT]);
      const flagged = flagValue === 'yes';
      const wrong = object === false || name === false;
      const right = name === true && object !== false;
      out.cards[lang]++;
      if (flagged) {
        out.precision[lang].of++;
        if (wrong) out.precision[lang].hit++;
      }
      if (wrong) {
        out.recall[lang].of++;
        if (flagged) out.recall[lang].hit++;
      }
      if (!inScript(word, lang)) {
        out.scriptCatch[lang].of++;
        if (flagged) out.scriptCatch[lang].hit++;
      } else if (object === true && name === false) {
        out.meaningCatch[lang].of++;
        if (flagged) out.meaningCatch[lang].hit++;
      }
      if (right && inScript(word, lang)) {
        out.falseFlag[lang].of++;
        if (flagged) out.falseFlag[lang].hit++;
        if (isLoanword(word, r['english'] ?? '', lang)) {
          out.loanwordFalseFlag[lang].of++;
          if (flagged) out.loanwordFalseFlag[lang].hit++;
        }
      }
    }
  return out;
}

export function render(s: ReviewSummary): string {
  if (s.pending) return PENDING;
  const line = (name: string, m: Record<Lang, Rate>) =>
    `| ${name} | ${frac(m.hi)} (${pct(m.hi)}) | ${frac(m.kn)} (${pct(m.kn)}) |`;
  return [
    `Reviewed rows: ${s.reviewedRows}. Reviewers: ${s.reviewers.join(', ')}. Cards answered: Hindi ${s.cards.hi}, Kannada ${s.cards.kn}.`,
    '',
    '| Measure (native-speaker review) | Hindi | Kannada |',
    '|---|---|---|',
    line('Flag precision (flagged and really wrong ÷ flagged)', s.precision),
    line('Flag recall (wrong cards that were flagged ÷ wrong cards)', s.recall),
    line('Wrong-meaning catch', s.meaningCatch),
    line('Script-error catch', s.scriptCatch),
    line('False-flag on right cards', s.falseFlag),
    line('Loanword false-flag', s.loanwordFalseFlag),
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'bench/review.csv';
  const rows = existsSync(file) ? parseCsv(readFileSync(file, 'utf8')) : [];
  const text = render(reviewSummary(rows));
  console.log(text);
  if (process.argv.includes('--write')) {
    const doc = readFileSync('docs/BENCHMARK.md', 'utf8');
    const re = /<!-- review-summary -->[\s\S]*?<!-- \/review-summary -->/;
    if (!re.test(doc)) console.log('docs/BENCHMARK.md has no <!-- review-summary --> block.');
    else {
      writeFileSync(
        'docs/BENCHMARK.md',
        doc.replace(re, () => `<!-- review-summary -->\n${text}\n<!-- /review-summary -->`),
      );
      console.log('Updated docs/BENCHMARK.md');
    }
  }
}
