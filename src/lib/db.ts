import Dexie, { type EntityTable } from 'dexie';
import { voiceMonkey } from './alexa';
import type { Board, Card, Child } from './api';
import type { Day } from './stats';
import type { UsageEvent } from './usage';

export type BoardSnapshot = {
  childId: string;
  child: Child;
  board: Board;
  cards: Card[];
  /** Last 14 days of taps, for glow. Missing on snapshots saved before glow existed. */
  usage?: Day[];
  syncedAt: string;
};

/** On-device copy of the board, its images and recordings, and usage not yet synced. */
export const db = new Dexie('bol') as Dexie & {
  boards: EntityTable<BoardSnapshot, 'childId'>;
  blobs: EntityTable<{ key: string; blob: Blob }, 'key'>;
  events: EntityTable<UsageEvent & { id?: number }, 'id'>;
};
db.version(1).stores({ boards: 'childId', blobs: 'key', events: '++id' });

export const LAST_CHILD = 'bol:lastChild';

/** Removes everything Bol keeps on this device (used on sign-out). */
export async function clearDevice() {
  localStorage.removeItem(LAST_CHILD);
  voiceMonkey.set(undefined); // Or the next family's sentences would be said on this family's Echo.
  await Promise.all(db.tables.map((t) => t.clear()));
}
