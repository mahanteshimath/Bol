/**
 * A stopwatch for the manual baseline in docs/BENCHMARK.md: how long a person takes to make 6 photo
 * cards by hand, against one Bol snap of the same table. It only records what you time here, by
 * hand, at a terminal. It never guesses or fills in a time.
 *
 *   npx tsx scripts/time-manual-baseline.ts --who "Asha" --phone "Pixel 7"          both runs, in order
 *   npx tsx scripts/time-manual-baseline.ts --who "Asha" --phone "Pixel 7" --only snap    one run
 *   npx tsx scripts/time-manual-baseline.ts --list                                  show what is recorded
 *   npx tsx scripts/time-manual-baseline.ts --rebuild                               rewrite the table from the saved runs
 *
 * Press Enter to start the watch at your first tap and Enter again when the last card is on the
 * board. After the snap run it asks how many cards were added and how many needed a fix. Runs are
 * saved to bench/results/manual-baseline.json and the table between <!-- manual-baseline --> markers
 * in docs/BENCHMARK.md is rewritten from them. Add `--note "first try"` to say so in the table.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

export type Run = {
  who: string;
  phone: string;
  date: string;
  note?: string;
  /** Seconds to make 6 cards by hand. Absent when that run was not timed. */
  handSeconds?: number;
  /** Seconds for one snap, with the cards it added and the ones that needed a fix. */
  snap?: { seconds: number; added: number; fixed: number };
};

export const SAVED = 'bench/results/manual-baseline.json';
const HEADER =
  '| Who | Phone | 6 cards by hand | One snap (cards added, fixed) | Date |\n| --- | ----- | --------------- | ----------------------------- | ---- |';
const EMPTY = '|     |       | not yet         | not yet                       |      |';

/** 83.4 → "1:23.4 (83.4 s)". */
export function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = (seconds - m * 60).toFixed(1).padStart(4, '0');
  return `${m}:${s} (${seconds.toFixed(1)} s)`;
}

const cell = (s: string) => s.replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

export function renderTable(runs: Run[]) {
  if (!runs.length) return `${HEADER}\n${EMPTY}`;
  const rows = runs.map((r) =>
    [
      cell(r.who),
      cell(r.phone),
      r.handSeconds === undefined ? 'not yet' : formatDuration(r.handSeconds),
      r.snap
        ? `${formatDuration(r.snap.seconds)} (${r.snap.added} added, ${r.snap.fixed} fixed)`
        : 'not yet',
      `${r.date}${r.note ? ` (${cell(r.note)})` : ''}`,
    ].join(' | '),
  );
  return `${HEADER}\n${rows.map((r) => `| ${r} |`).join('\n')}`;
}

/** Puts `table` between the markers; undefined when the document has none. */
export function updateDoc(doc: string, table: string) {
  const re = /<!-- manual-baseline -->[\s\S]*?<!-- \/manual-baseline -->/;
  return re.test(doc)
    ? doc.replace(re, () => `<!-- manual-baseline -->\n${table}\n<!-- /manual-baseline -->`)
    : undefined;
}

const load = (): Run[] => (existsSync(SAVED) ? JSON.parse(readFileSync(SAVED, 'utf8')) : []);

function save(runs: Run[]) {
  mkdirSync('bench/results', { recursive: true });
  writeFileSync(SAVED, JSON.stringify(runs, null, 1));
  const doc = readFileSync('docs/BENCHMARK.md', 'utf8');
  const next = updateDoc(doc, renderTable(runs));
  if (next) writeFileSync('docs/BENCHMARK.md', next);
  else console.log('docs/BENCHMARK.md has no <!-- manual-baseline --> block: table not updated.');
}

async function main() {
  const arg = (name: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  if (process.argv.includes('--list')) {
    console.log(renderTable(load()));
    return;
  }
  if (process.argv.includes('--rebuild')) {
    save(load());
    console.log(renderTable(load()));
    return;
  }
  if (!process.stdin.isTTY) {
    console.error(
      'This needs a real terminal and a person with a stopwatch: nothing was recorded.',
    );
    process.exit(1);
  }
  const who = arg('who');
  const phone = arg('phone');
  const only = arg('only');
  if (!who || !phone || (only && only !== 'hand' && only !== 'snap')) {
    console.error('Usage: --who "<name>" --phone "<model>" [--only hand|snap] [--note "<text>"]');
    process.exit(1);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const time = async (what: string) => {
    await rl.question(`\n${what}\nPress Enter at your first tap to start the watch… `);
    const t = performance.now();
    await rl.question('Running. Press Enter the moment the last card is on the board… ');
    const seconds = (performance.now() - t) / 1000;
    console.log(`Stopped at ${formatDuration(seconds)}`);
    return seconds;
  };
  const count = async (q: string) => {
    for (;;) {
      const n = Number(await rl.question(q));
      if (Number.isInteger(n) && n >= 0) return n;
      console.log('A whole number, please.');
    }
  };
  const run: Run = { who, phone, date: new Date().toISOString().slice(0, 10), note: arg('note') };
  if (only !== 'snap')
    run.handSeconds = await time(
      'BY HAND, 6 cards: Add card, photo, crop, type the word, record it, place it on the board, six times.',
    );
  if (only !== 'hand') {
    const seconds = await time(
      'ONE SNAP of the same table: Snap a scene, photo, wait, untick or fix, Add.',
    );
    const added = await count('How many cards did the snap add? ');
    const fixed = await count('How many of those needed a fix (a word or an untick)? ');
    run.snap = { seconds, added, fixed };
  }
  rl.close();
  save([...load(), run]);
  console.log(`\nSaved to ${SAVED} and docs/BENCHMARK.md:\n${renderTable([run])}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
