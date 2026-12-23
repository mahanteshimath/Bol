/**
 * Scores the benchmark once reviewers have filled bench/review.csv (docs/BENCHMARK.md).
 *
 *   npx tsx scripts/bench-score.ts
 *
 * Reads bench/review.csv and bench/results/scenes.csv, prints the summary and rewrites the block
 * between <!-- score --> and <!-- /score --> in docs/BENCHMARK.md. Only answered cells count:
 * a blank cell is "not reviewed yet", never "correct".
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REVIEW_COLUMNS = [
  'object correct (y/n)',
  'Hindi name correct (y/n)',
  'Kannada name correct (y/n)',
  'reviewer',
];
const [OBJECT, HINDI, KANNADA] = REVIEW_COLUMNS;

/** RFC 4180 CSV with a BOM, so Excel shows Devanagari and Kannada correctly. */
export const csv = (rows: string[][]) =>
  '\uFEFF' +
  rows
    .map((r) => r.map((c) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
    .join('\r\n') +
  '\r\n';

/** CSV text → one record per row, keyed by the header. Handles quotes, doubled quotes and CRLF. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') cell += s[i++];
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === '\n' || ch === '\r') {
      rows[rows.length - 1].push(cell);
      cell = '';
      if (ch === '\r' && s[i + 1] === '\n') i++;
      if (ch !== ',') rows.push([]);
    } else cell += ch;
  }
  if (cell || rows[rows.length - 1].length) rows[rows.length - 1].push(cell);
  const [header = [], ...body] = rows.filter((r) => r.some((c) => c !== ''));
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const yn = (v = '') => (/^y/i.test(v.trim()) ? true : /^n/i.test(v.trim()) ? false : undefined);
/** Nearest-rank percentile. */
export const percentile = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)] : NaN;
};

export function score(cards: Record<string, string>[], seconds: number[]) {
  const rate = (col: string, has: (r: Record<string, string>) => boolean = () => true) => {
    const answered = cards
      .filter(has)
      .map((r) => yn(r[col]))
      .filter((v) => v !== undefined);
    return { right: answered.filter(Boolean).length, of: answered.length };
  };
  /** A card's word is wrong when its object or its name is wrong; the self-check should flag it. */
  const check = (name: string, local: string, flag: string) => {
    const out = { caught: 0, missed: 0, falseAlarm: 0, rightAndClear: 0 };
    for (const r of cards.filter((r) => r[local])) {
      const obj = yn(r[OBJECT]);
      const word = yn(r[name]);
      if (obj === undefined || (obj && word === undefined)) continue;
      const wrong = !obj || !word;
      const flagged = r[flag] === 'yes';
      out[wrong ? (flagged ? 'caught' : 'missed') : flagged ? 'falseAlarm' : 'rightAndClear']++;
    }
    return out;
  };
  return {
    cards: cards.length,
    object: rate(OBJECT),
    hindi: rate(HINDI, (r) => !!r.hindi),
    kannada: rate(KANNADA, (r) => !!r.kannada),
    checkHi: check(HINDI, 'hindi', 'check this word (hi)'),
    checkKn: check(KANNADA, 'kannada', 'check this word (kn)'),
    median: percentile(seconds, 50),
    p90: percentile(seconds, 90),
  };
}

const pct = ({ right, of }: { right: number; of: number }) =>
  of ? `${((100 * right) / of).toFixed(1)}% (${right} of ${of})` : 'not reviewed yet';

export function report(s: ReturnType<typeof score>, scenes: number, errors: number) {
  const c = (x: ReturnType<typeof score>['checkHi']) =>
    x.caught + x.missed + x.falseAlarm + x.rightAndClear
      ? `${x.caught} caught, ${x.missed} missed, ${x.falseAlarm} false alarms`
      : 'not reviewed yet';
  return `| Measure | Result |
|---|---|
| Scenes run | ${scenes}${errors ? ` (${errors} returned an error)` : ''} |
| Cards suggested | ${s.cards} (${scenes ? (s.cards / scenes).toFixed(1) : 0} a scene) |
| Object correct | ${pct(s.object)} |
| Hindi name correct | ${pct(s.hindi)} |
| Kannada name correct | ${pct(s.kannada)} |
| Self-check on wrong Hindi cards | ${c(s.checkHi)} |
| Self-check on wrong Kannada cards | ${c(s.checkKn)} |
| Seconds, upload to suggestions | median ${s.median.toFixed(1)}, p90 ${s.p90.toFixed(1)} |`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (!existsSync('bench/review.csv') || !existsSync('bench/results/scenes.csv')) {
    console.error('Run scripts/bench-cards.ts first.');
    process.exit(1);
  }
  const scenes = parseCsv(readFileSync('bench/results/scenes.csv', 'utf8'));
  const s = score(
    parseCsv(readFileSync('bench/review.csv', 'utf8')),
    scenes.map((r) => Number(r['seconds upload to suggestions'])),
  );
  const table = report(s, scenes.length, scenes.filter((r) => r.error).length);
  console.log(table);
  const doc = 'docs/BENCHMARK.md';
  if (existsSync(doc))
    writeFileSync(
      doc,
      readFileSync(doc, 'utf8').replace(
        /<!-- score -->[\s\S]*<!-- \/score -->/,
        `<!-- score -->\n${table}\n\nScored ${new Date().toISOString().slice(0, 10)} by \`scripts/bench-score.ts\`.\n<!-- /score -->`,
      ),
    );
}
