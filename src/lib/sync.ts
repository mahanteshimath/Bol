import { getChild, getUsageDay, loadBoard, saveUsageDay } from './api';
import { db, type BoardSnapshot } from './db';
import { getMedia, isMediaKey } from './media';
import { groupByDay, mergeUsage, type UsageEvent } from './usage';

export const localBoard = (childId: string) => db.boards.get(childId);

/** Pulls the board from the cloud, caches every image and recording, and stores the snapshot. */
export async function syncBoard(childId: string): Promise<BoardSnapshot> {
  const child = await getChild(childId);
  const { board, cards } = await loadBoard(child);
  await Promise.all(
    cards
      .flatMap((c) => [c.imageKey, c.audioKey])
      .filter(isMediaKey)
      .map((key) => getMedia(key).catch(() => undefined)),
  );
  const snapshot = { childId, child, board, cards, syncedAt: new Date().toISOString() };
  await db.boards.put(snapshot);
  return snapshot;
}

export const queueUsage = (e: UsageEvent) => db.events.add(e);

let flushing: Promise<void> | undefined;

/**
 * Merges queued usage into UsageDay rows; events are deleted only after their row is saved.
 * ponytail: read-modify-write, so two devices syncing the same child in the same second can lose
 * a few taps. Fine for one family's phone; a counter mutation in a Lambda would fix it.
 */
export function flushUsage(): Promise<void> {
  if (!navigator.onLine) return Promise.resolve();
  return (flushing ??= (async () => {
    for (const g of groupByDay(await db.events.toArray())) {
      const existing = await getUsageDay(g.childId, g.date);
      await saveUsageDay(existing?.id, g.childId, g.date, mergeUsage(existing, g.events));
      await db.events.bulkDelete(g.events.map((e) => e.id!));
    }
  })()
    .catch((e) => console.warn('Usage sync will retry', e))
    .finally(() => (flushing = undefined)));
}
