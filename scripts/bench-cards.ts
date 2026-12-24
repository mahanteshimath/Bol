/**
 * Accuracy benchmark for Snap a scene (docs/BENCHMARK.md). Every photo in bench/photos/{mine,cc0}
 * goes through the deployed /api/make-cards twice, self-check included: once for a Hindi child and
 * once for a Kannada child. Cards from the two runs are joined by their Rekognition box.
 *
 *   npx tsx scripts/bench-cards.ts --dry    validate sources and print the cost estimate, no AWS calls
 *   npx tsx scripts/bench-cards.ts          run it (same environment as scripts/verify-*.ts, see lib.ts)
 *   npx tsx scripts/bench-cards.ts --tag v2 write raw-v2.json, scenes-v2.csv and review-v2.csv instead, keeping the last run
 *   npx tsx scripts/bench-cards.ts --tag v3 --env production
 *                                           Step 15: every photo under bench/photos/*, against BOL_API_URL; the exact cost is read from the
 *                                           function's own token log (`aws amplifygen3 logs get -e <env>`); writes the Step 14 vs Step 15
 *                                           table between <!-- step15 --> markers in docs/BENCHMARK.md
 *   npx tsx scripts/bench-cards.ts --tag v3 --report-only
 *                                           rebuild that table from bench/results/raw-v3.json, no AWS calls
 *
 * Each folder holds JPEGs (under 6 MB) and sources.json:
 *   [{ "file": "breakfast-table-1.jpg", "category": "breakfast-table", "source": "URL or 'own photo'", "licence": "CC0" | "Public domain" | "own" }]
 *
 * Writes bench/results/raw.json, bench/results/scenes.csv and bench/review.csv (one row per card,
 * empty review columns). A review.csv that already has answers is never overwritten: the new sheet
 * goes to bench/review.new.csv instead.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DetectLabelsCommand, RekognitionClient } from '@aws-sdk/client-rekognition';
import { iou, pickCandidates, type Box } from '../functions/bol/src/makeCards/logic';
import {
  comparisonTable,
  loadPrecheck,
  readCost,
  summarize,
  type BenchRaw,
  type Summary,
} from './bench-metrics';
import { csv, parseCsv, REVIEW_COLUMNS } from './bench-score';
import { makeUser, removeUsers, seedChild, setQuota } from './lib';

type Source = {
  file: string;
  category: string;
  source: string;
  licence: string;
  /** "india" marks an Indian household scene (counted in the Step 15 table). */
  region?: string;
};
type Card = { box: Box; label: string; labelLocal: string; doubtful?: boolean };
type Run = { seconds: number; error?: string; cards: Card[] };

const LICENCES = ['CC0', 'Public domain', 'own'];
const tag = process.argv.includes('--tag')
  ? `-${process.argv[process.argv.indexOf('--tag') + 1]}`
  : '';
// Every folder under bench/photos that has a sources.json (mine/ is git-ignored, cc0/ is committed).
const DIRS = existsSync('bench/photos')
  ? readdirSync('bench/photos', { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => join('bench/photos', d.name))
  : [];
const ENV = process.argv.includes('--env')
  ? process.argv[process.argv.indexOf('--env') + 1]
  : 'production';
const photos = DIRS.filter((d) => existsSync(join(d, 'sources.json'))).flatMap((dir) =>
  (JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')) as Source[]).map((s) => ({
    ...s,
    path: join(dir, s.file),
  })),
);
const bad = photos.filter(
  (p) =>
    !LICENCES.includes(p.licence) ||
    !p.source ||
    !p.category ||
    !existsSync(p.path) ||
    readFileSync(p.path).length > 6 * 1024 * 1024,
);
if (!photos.length || bad.length) {
  console.error(
    `Need photos with sources.json in ${DIRS.join(' or ')}, each CC0, Public domain or own, under 6 MB.`,
    bad.map((p) => p.path),
  );
  process.exit(1);
}

// Published us-east-1 prices (docs/COST.md): DetectLabels $0.001 an image; Nova Lite $0.00006 /
// 1K input and $0.00024 / 1K output tokens. Ten real scans used 1,725–3,178 input and 167–555 output
// tokens; every call is priced at 3.2K in / 0.6K out, and the self-check as a full call, to stay high.
const n = photos.length;
const rek = n * 3 * 0.001; // two app runs + the bench's own DetectLabels for the label list
// Per app run: naming, self-check, back-translation and (only for doubted words) the re-prompt = up to 4 calls.
const nova = n * 2 * 4 * (3.2 * 0.00006 + 0.6 * 0.00024);
console.log(
  `${n} photos: ${n * 3} DetectLabels ($${rek.toFixed(3)}) + up to ${n * 8} Nova Lite calls ($${nova.toFixed(3)}) ≈ $${(rek + nova).toFixed(2)}, plus S3 and Lambda pennies.`,
);
if (process.argv.includes('--dry')) process.exit(0);
const STEP14 = 'bench/results/raw-v2.json';
const STEP14_COST = 'bench/results/step14-cost.json';
const STEP15 = 'bench/results/raw-v3.json';

/** Writes the Step 14 vs Step 15 table under docs/BENCHMARK.md's <!-- step15 --> marker and prints it. */
function report(raw: BenchRaw) {
  const pre = loadPrecheck();
  const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as BenchRaw;
  const before = load(STEP14);
  if (!before.cost && existsSync(STEP14_COST))
    before.cost = JSON.parse(readFileSync(STEP14_COST, 'utf8'));
  // Earlier runs predate the region field: the one Indian scene is karnataka-thali.jpg (bench/SOURCES.md).
  const regions = new Map(photos.map((p) => [p.file, p.region]));
  const runs: [string, BenchRaw, string][] = [['Step 14', before, STEP14]];
  if (tag !== '-v3' && existsSync(STEP15)) runs.push(['Step 15', load(STEP15), STEP15]);
  runs.push([tag === '-v3' ? 'Step 15' : 'Step 15C/D', raw, `bench/results/raw${tag}.json`]);
  for (const [, r] of runs) for (const s of r.scenes) s.region ??= regions.get(s.file);
  const sums = runs.map(([name, r]) => [name, summarize(r, pre)] as [string, Summary]);
  const table = comparisonTable(sums);
  const after = sums[sums.length - 1][1];
  const note = [
    ...runs.map(
      ([name, r, file]) => `${name}: \`${file}\` (${r.date}${r.api ? `, ${r.api}` : ''}).`,
    ),
    'Word reference: the AI pre-check `bench/CARD_REVIEW_PRECHECK.csv`, not a native-speaker review. A card is judged by the word the model first gave; a word Bol swapped or blanked counts as handled.',
    `Cards with no pre-check row are not counted (${sums.map(([n, s]) => `${n}: ${s.unreferenced.length}`).join(', ')}).`,
  ].join('\n');
  console.log(`${table}\n\n${note}`);
  if (after.unreferenced.length)
    console.log(`Unreferenced in the latest run:\n  ${after.unreferenced.join('\n  ')}`);
  const doc = readFileSync('docs/BENCHMARK.md', 'utf8');
  const open = '<!-- step15 -->';
  const close = '<!-- /step15 -->';
  if (doc.includes(open) && doc.includes(close)) {
    const block = `${open}\n${table}\n\n${note.replace(/\n/g, '\n\n')}\n${close}`;
    writeFileSync(
      'docs/BENCHMARK.md',
      doc.replace(new RegExp(`${open}[\\s\\S]*?${close}`), () => block),
    );
    console.log('Updated docs/BENCHMARK.md');
  } else console.log('docs/BENCHMARK.md has no <!-- step15 --> block: table printed only.');
}
if (process.argv.includes('--report-only')) {
  report(JSON.parse(readFileSync(`bench/results/raw${tag}.json`, 'utf8')));
  process.exit(0);
}
const startedAt = new Date();

const rekognition = new RekognitionClient({ region: 'us-east-1' });
const scenes: {
  file: string;
  category: string;
  source: string;
  licence: string;
  labels: string[];
  candidates: string[];
  hi: Run;
  kn: Run;
  region?: string;
}[] = [];
try {
  const user = await makeUser('bench');
  const hi = (await seedChild(user, 'Bench hi', 'hi')).childId;
  const kn = (await seedChild(user, 'Bench kn', 'kn')).childId;
  const make = async (key: string, childId: string, since: number): Promise<Run> => {
    await setQuota(user.id, 'scan', 0); // ponytail: the test user's quota is reset so all 60 runs fit in one day.
    const res = await user.api<{ error?: string; cards?: Card[] }>('/make-cards', {
      imageKey: key,
      mode: 'scene',
      childId,
    });
    return { seconds: (Date.now() - since) / 1000, error: res.error, cards: res.cards ?? [] };
  };
  for (const [i, p] of photos.entries()) {
    const bytes = readFileSync(p.path);
    // Same call and threshold as the app, so "labels" is what the app saw and "candidates" what it kept.
    const { Labels = [] } = await rekognition.send(
      new DetectLabelsCommand({ Image: { Bytes: bytes }, MinConfidence: 70, MaxLabels: 30 }),
    );
    const key = user.media(`scenes/${randomUUID()}.jpg`);
    const t = Date.now(); // "upload to suggestions": the clock starts before the upload, as in the app.
    await user.upload(key, bytes, 'image/jpeg');
    const hiRun = await make(key, hi, t);
    const knRun = await make(key, kn, Date.now());
    scenes.push({
      ...p,
      labels: Labels.map((l) => l.Name ?? ''),
      candidates: pickCandidates(Labels).map((c) => c.hints.join('/')),
      hi: hiRun,
      kn: knRun,
    });
    console.log(
      `${i + 1}/${n} ${p.file}: ${hiRun.cards.length} hi / ${knRun.cards.length} kn cards, ${hiRun.seconds.toFixed(1)} s${(hiRun.error ?? knRun.error) ? ` (${hiRun.error ?? knRun.error})` : ''}`,
    );
  }
  await user.api('/media/delete-all');
} catch (e) {
  console.error(e);
  await removeUsers();
  process.exit(1); // A half run would overwrite the last good results.
}
await removeUsers();

mkdirSync('bench/results', { recursive: true });
const finishedAt = new Date();
// Exact cost: the bench's own DetectLabels calls plus what the function logged for each makeCards call
// (Rekognition per scene call, Nova input and output tokens), priced at the published rates.
let cost: BenchRaw['cost'];
try {
  cost = readCost(ENV, startedAt, new Date(finishedAt.getTime() + 60_000), n, scenes.length);
  const expected = scenes.length * 2;
  if (cost.events !== expected)
    console.warn(
      `Cost: ${cost.events} makeCards log events in the window, expected ${expected}: check for other traffic or log delay.`,
    );
} catch (e) {
  console.warn('Could not read the cost from the logs:', e);
}
const raw: BenchRaw = {
  date: finishedAt.toISOString(),
  startedAt: startedAt.toISOString(),
  api: process.env.BOL_API_URL,
  scenes,
  cost,
};
writeFileSync(`bench/results/raw${tag}.json`, JSON.stringify(raw, null, 1));
writeFileSync(
  `bench/results/scenes${tag}.csv`,
  csv([
    [
      'scene',
      'file',
      'category',
      'licence',
      'rekognition labels',
      'objects kept',
      'cards hi',
      'cards kn',
      'flagged hi',
      'flagged kn',
      'seconds upload to suggestions',
      'seconds kn run',
      'error',
      'source',
    ],
    ...scenes.map((s, i) => [
      String(i + 1),
      s.file,
      s.category,
      s.licence,
      s.labels.join('; '),
      s.candidates.join('; '),
      String(s.hi.cards.length),
      String(s.kn.cards.length),
      String(s.hi.cards.filter((c) => c.doubtful).length),
      String(s.kn.cards.filter((c) => c.doubtful).length),
      s.hi.seconds.toFixed(1),
      s.kn.seconds.toFixed(1),
      s.hi.error ?? s.kn.error ?? '',
      s.source,
    ]),
  ]),
);

// One row per object: a Hindi-run card and the Kannada-run card on the same box (IoU > 0.9).
const rows: string[][] = [];
scenes.forEach((s, i) => {
  const kn = [...s.kn.cards];
  const row = (h?: Card, k?: Card) =>
    rows.push([
      String(i + 1),
      s.file,
      s.category,
      h?.label ?? k?.label ?? '',
      h?.labelLocal ?? '',
      k?.labelLocal ?? '',
      h ? (h.doubtful ? 'yes' : 'no') : '',
      k ? (k.doubtful ? 'yes' : 'no') : '',
      ...REVIEW_COLUMNS.map(() => ''),
    ]);
  for (const h of s.hi.cards) {
    const j = kn.findIndex((k) => iou(k.box, h.box) > 0.9);
    row(h, j >= 0 ? kn.splice(j, 1)[0] : undefined);
  }
  for (const k of kn) row(undefined, k);
});
const header = [
  'scene',
  'file',
  'category',
  'english',
  'hindi',
  'kannada',
  'check this word (hi)',
  'check this word (kn)',
  ...REVIEW_COLUMNS,
];
const old = existsSync('bench/review.csv')
  ? parseCsv(readFileSync('bench/review.csv', 'utf8'))
  : [];
const answered = old.some((r) => REVIEW_COLUMNS.some((c) => r[c]?.trim()));
const out = tag ? `bench/review${tag}.csv` : answered ? 'bench/review.new.csv' : 'bench/review.csv';
writeFileSync(out, csv([header, ...rows]));
console.log(
  `Wrote bench/results/raw${tag}.json, bench/results/scenes${tag}.csv and ${out} (${rows.length} cards).`,
);
report(raw);
