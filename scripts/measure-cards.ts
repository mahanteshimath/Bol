/**
 * Accuracy run for Snap a scene: 20 Indian home photos through the deployed /api/make-cards, written
 * to docs/MEASUREMENTS.md with blank "native speaker correct?" columns to fill in by hand.
 *
 *   npx tsx scripts/measure-cards.ts [photos-dir]     (default scripts/measure-photos)
 *
 * The folder holds JPEGs (under 6 MB) and sources.json:
 *   [{ "file": "kitchen-1.jpg", "source": "https://… or 'own photo'", "licence": "CC0" | "own", "language": "kn" }]
 * Only CC0 or the author's own photos are accepted. Same environment as scripts/verify-*.ts (see lib.ts).
 * Cost: one Rekognition DetectLabels + one or two Nova Lite calls per photo (see docs/COST.md).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeUser, removeUsers, seedChild, setQuota } from './lib';

type Source = { file: string; source: string; licence: string; language: string };
type Card = { label: string; labelLocal: string; doubtful?: boolean };

const dir = process.argv[2] ?? 'scripts/measure-photos';
const sources = JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')) as Source[];
const bad = sources.filter((s) => !['CC0', 'own'].includes(s.licence) || !s.source);
if (sources.length < 10 || sources.length > 20 || bad.length) {
  console.error(
    `Need 10–20 photos, each CC0 or own with a source (got ${sources.length}, ${bad.length} bad).`,
  );
  process.exit(1);
}

const cell = (s: string) => s.replace(/\|/g, '\\|');
const rows: string[] = [];
const photoRows: string[] = [];
let total = { cards: 0, flagged: 0, seconds: 0 };
try {
  const user = await makeUser('measure');
  const children = new Map<string, string>();
  for (const [n, s] of sources.entries()) {
    if (!children.has(s.language))
      children.set(
        s.language,
        (await seedChild(user, `Measure ${s.language}`, s.language)).childId,
      );
    await setQuota(user.id, 'scan', 0); // ponytail: the test user's quota is reset so all 20 run in one day.
    const key = user.media(`scenes/${randomUUID()}.jpg`);
    await user.upload(key, readFileSync(join(dir, s.file)), 'image/jpeg');
    const t = Date.now();
    const res = await user.api<{ error?: string; cards?: Card[] }>('/make-cards', {
      imageKey: key,
      mode: 'scene',
      childId: children.get(s.language),
    });
    const seconds = (Date.now() - t) / 1000;
    const cards = res.cards ?? [];
    const flagged = cards.filter((c) => c.doubtful).length;
    total = {
      cards: total.cards + cards.length,
      flagged: total.flagged + flagged,
      seconds: total.seconds + seconds,
    };
    console.log(
      `${n + 1}. ${s.file}: ${cards.length} cards, ${flagged} flagged, ${seconds.toFixed(1)} s${res.error ? ` (${res.error})` : ''}`,
    );
    photoRows.push(
      `| ${n + 1} | ${cell(s.file)} | ${s.language} | ${cards.length} | ${seconds.toFixed(1)} | ${flagged} | ${res.error ?? ''} | ${cell(s.source)} (${s.licence}) |`,
    );
    for (const c of cards)
      rows.push(
        `| ${n + 1} | ${cell(c.label)} | ${cell(c.labelLocal)} | ${c.doubtful ? 'check this word' : ''} | | |`,
      );
  }
  await user.api('/media/delete-all');
} catch (e) {
  console.error(e);
  await removeUsers();
  process.exit(1); // A half run would overwrite the last good MEASUREMENTS.md.
}
await removeUsers();

const avg = (x: number) => (x / sources.length).toFixed(1);
writeFileSync(
  'docs/MEASUREMENTS.md',
  `# Snap a scene: measurements

Made by \`scripts/measure-cards.ts\` on ${new Date().toISOString().slice(0, 10)} against ${process.env.BOL_API_URL ?? 'the local API'}. Each photo went through \`/api/make-cards\` in scene mode, self-check included. "Seconds" is the full round trip from this machine.

**Totals:** ${total.cards} cards suggested (${avg(total.cards)} a photo), ${total.flagged} flagged "check this word", ${avg(total.seconds)} s a photo on average.

The two right-hand columns of the card table are for a native speaker of the child's language to fill in: is the English word right for the picture, and is the home-language word what a family would say?

## Photos

| # | File | Language | Cards suggested | Seconds | Flagged | Error | Source (licence) |
|---|---|---|---|---|---|---|---|
${photoRows.join('\n')}

## Cards

| Photo | English | Home language | Self-check | English correct? (y/n) | Native speaker correct? (y/n) |
|---|---|---|---|---|---|
${rows.join('\n')}
`,
);
console.log('Wrote docs/MEASUREMENTS.md');
