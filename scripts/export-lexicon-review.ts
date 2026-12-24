/**
 * Writes the household lexicon as a review sheet for native speakers (docs/LEXICON.md):
 *
 *   npx tsx scripts/export-lexicon-review.ts          writes bench/lexicon-review.csv
 *
 * One row per label and language: the preferred word, every accepted word, and empty columns for the
 * reviewer. It never fills them in. `npx tsx scripts/export-lexicon-review.ts --summary` counts the
 * rows a reviewer has answered; with none answered it prints "Pending human review in
 * bench/lexicon-review.csv".
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  LEXICON_LABELS,
  lexiconVerdict,
  lexiconWords,
} from '../functions/bol/src/makeCards/lexicon';
import { csv, parseCsv } from './bench-score';

const FILE = 'bench/lexicon-review.csv';
const LANGS = { kn: 'Kannada', hi: 'Hindi', ta: 'Tamil', te: 'Telugu', mr: 'Marathi' } as const;
const COLS = ['preferred word is right (y/n)', 'better word, if any', 'reviewer'];

if (process.argv.includes('--summary')) {
  const rows = existsSync(FILE) ? parseCsv(readFileSync(FILE, 'utf8')) : [];
  const answered = rows.filter((r) => r['reviewer']?.trim() && /^[yn]/i.test(r[COLS[0]] ?? ''));
  if (!answered.length) console.log(`Pending human review in ${FILE}`);
  else {
    const right = answered.filter((r) => /^y/i.test(r[COLS[0]])).length;
    console.log(
      `${answered.length} of ${rows.length} rows reviewed; preferred word right in ${right}.`,
    );
  }
} else {
  const rows: string[][] = [
    ['english label', 'language', 'preferred word', 'accepted words', ...COLS],
  ];
  // Alias labels (phone / mobile phone, cup / mug) share one entry: list each entry once.
  const seen = new Set<string>();
  for (const label of LEXICON_LABELS)
    for (const [code, name] of Object.entries(LANGS)) {
      const v = lexiconVerdict('', label, code);
      if (v.kind !== 'replace') continue;
      const words = lexiconWords(label, code).join(' / ');
      const key = `${code}|${v.word}|${words}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push([label, name, v.word, words, '', '', '']);
    }
  writeFileSync(FILE, csv(rows));
  console.log(`Wrote ${FILE}: ${rows.length - 1} rows, review columns empty.`);
}
