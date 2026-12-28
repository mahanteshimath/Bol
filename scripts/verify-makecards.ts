/**
 * Live check of card making (Rekognition + Bedrock) through the Bol API on a Gen 3 backend.
 * Creates two throwaway users, runs it against a real photo, then cleans up. See scripts/lib.ts.
 *
 *   npx tsx scripts/verify-makecards.ts path\to\scene.jpg
 *
 * The photo must be a JPEG. Your AWS credentials only sign the admin calls and set the quota count.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  check,
  fail,
  finish,
  getQuota,
  makeUser,
  removeUsers,
  seedChild,
  setQuota,
  type TestUser,
} from './lib';

const photo = readFileSync(process.argv[2] ?? '');
type Made = {
  error?: string;
  cards: {
    label: string;
    labelLocal: string;
    category: string;
    confidence: number;
    doubtful?: boolean;
    box: Record<'left' | 'top' | 'width' | 'height', number>;
  }[];
};

async function upload(user: TestUser) {
  const key = user.media(`scenes/${randomUUID()}.jpg`);
  await user.upload(key, photo, 'image/jpeg');
  return key;
}
const run = async (user: TestUser, args: { imageKey: string; mode: string; childId: string }) => {
  const t = Date.now();
  const res = await user.api<Made>('/make-cards', args);
  return { ...res, cards: res.cards ?? [], ms: Date.now() - t };
};

try {
  const a = await makeUser('makecards-a');
  const b = await makeUser('makecards-b');
  const { childId: childA } = await seedChild(a, 'Makecards A', 'kn');
  const { childId: childB } = await seedChild(b, 'Makecards B', 'hi');
  const keyA = await upload(a);
  const keyB = await upload(b);

  const scene = await run(a, { imageKey: keyA, mode: 'scene', childId: childA });
  console.log(
    `      scene: ${scene.cards.length} cards in ${scene.ms} ms${scene.error ? ` (error ${scene.error})` : ''}`,
  );
  for (const c of scene.cards) {
    const x = c.box;
    console.log(
      `        ${c.label.padEnd(14)} ${c.labelLocal.padEnd(10)} ${c.category.padEnd(7)} conf ${c.confidence.toFixed(2)}  box ${[x.left, x.top, x.width, x.height].map((n) => n.toFixed(2)).join(' ')}`,
    );
  }
  check(
    'scene: 3-10 cards, no error',
    !scene.error && scene.cards.length >= 3 && scene.cards.length <= 10,
  );
  check(
    'scene: every card has a local-script word',
    scene.cards.every((c) => /\P{ASCII}/u.test(c.labelLocal)),
  );
  check(
    'scene: boxes are inside the photo',
    scene.cards.every(
      (c) =>
        c.box.left >= 0 &&
        c.box.top >= 0 &&
        c.box.left + c.box.width <= 1.001 &&
        c.box.top + c.box.height <= 1.001,
    ),
  );
  check(`scene: under 15 s (${scene.ms} ms)`, scene.ms < 15000);
  check(
    `scene: self-check ran (${scene.cards.filter((c) => c.doubtful).length} flagged)`,
    scene.cards.every((c) => typeof c.doubtful === 'boolean'),
  );

  const single = await run(a, { imageKey: keyA, mode: 'single', childId: childA });
  console.log(
    `      single: ${single.cards.map((c) => `${c.label}/${c.labelLocal}`).join(', ')} in ${single.ms} ms`,
  );
  check('single: exactly one card', !single.error && single.cards.length === 1);

  check(
    'bad key is rejected',
    (await run(a, { imageKey: a.media('images/x.jpg'), mode: 'scene', childId: childA })).error ===
      'BAD_REQUEST',
  );
  check(
    "B cannot use A's child",
    (await run(b, { imageKey: keyB, mode: 'scene', childId: childA })).error === 'NOT_FOUND',
  );
  // A's key is outside B's own media/ prefix, so Gen 3 refuses it before even looking (BAD_REQUEST).
  const stolen = await run(b, { imageKey: keyA, mode: 'scene', childId: childB });
  check(
    "B cannot scan A's photo",
    ['BAD_REQUEST', 'NOT_FOUND'].includes(stolen.error ?? '') && !stolen.cards.length,
  );

  await setQuota(a.id, 'scan', 29);
  check(
    '30th call of the day still works',
    !(await run(a, { imageKey: keyA, mode: 'single', childId: childA })).error,
  );
  check(
    '31st call is QUOTA_EXCEEDED',
    (await run(a, { imageKey: keyA, mode: 'single', childId: childA })).error === 'QUOTA_EXCEEDED',
  );
  const count = await getQuota(a.id, 'scan');
  check(`a rejected call does not raise the count (${count})`, count === 30);
  for (const u of [a, b]) await u.api('/media/delete-all');
} catch (e) {
  fail(e);
} finally {
  await removeUsers();
}
finish('makeCards');
