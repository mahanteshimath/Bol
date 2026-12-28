import { getChild, getUsageDay, listUsage, loadBoard, saveUsageDay } from './api';
import { db, type BoardSnapshot } from './db';
import { getMedia, isMediaKey } from './media';
import { addDays } from './stats';
import { groupByDay, localStamp, mergeUsage, type UsageEvent } from './usage';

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
  // The last 14 days of taps, kept for glow so it works offline. If they can't be fetched, keep the old ones.
  const usage = await listUsage(childId, addDays(localStamp().date, -13)).catch(
    async () => (await localBoard(childId))?.usage,
  );
  const snapshot = { childId, child, board, cards, usage, syncedAt: new Date().toISOString() };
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
      // Each day on its own: one that can't be saved must not hold back all the others.
      try {
        const existing = await getUsageDay(g.childId, g.date);
        await saveUsageDay(existing?.id, g.childId, g.date, mergeUsage(existing, g.events));
        await db.events.bulkDelete(g.events.map((e) => e.id!));
      } catch (e) {
        console.warn('Usage sync will retry', e);
      }
    }
  })()
    .catch((e) => console.warn('Usage sync will retry', e))
    .finally(() => (flushing = undefined)));
}
