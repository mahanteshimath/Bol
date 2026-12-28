/** Things that happen on the child board, queued on the device until they can be synced. */
export type UsageEvent =
  | { type: 'tap'; childId: string; date: string; hour: number; cardId: string }
  | { type: 'sentence'; childId: string; date: string; length: number }
  | { type: 'newCard'; childId: string; date: string; cardId: string };

export type Taps = Record<string, Record<string, number>>;

export type UsageTotals = {
  taps: Taps;
  sentences: number;
  maxSentenceLength: number;
  newCardIds: string[];
};

/** Local calendar date (YYYY-MM-DD) and hour, so "morning" means the family's morning. */
export function localStamp(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    hour: now.getHours(),
  };
}

/** `taps` can arrive as a JSON string or an already-parsed object. */
export function parseTaps(taps: unknown): Taps {
  if (typeof taps === 'string') return parseTaps(JSON.parse(taps));
  return taps && typeof taps === 'object' ? (taps as Taps) : {};
}

/** A UsageDay row as stored (every field nullable). */
type StoredDay = {
  taps?: unknown;
  sentences?: number | null;
  maxSentenceLength?: number | null;
  newCardIds?: (string | null)[] | null;
};

/** Adds queued events onto a day's totals. Pure: never mutates its inputs. */
export function mergeUsage(
  day: StoredDay | null | undefined,
  events: readonly UsageEvent[],
): UsageTotals {
  const taps: Taps = {};
  for (const [cardId, hours] of Object.entries(parseTaps(day?.taps))) taps[cardId] = { ...hours };
  let sentences = day?.sentences ?? 0;
  let maxSentenceLength = day?.maxSentenceLength ?? 0;
  const newCardIds = new Set((day?.newCardIds ?? []).filter((id) => id != null));

  for (const e of events) {
    if (e.type === 'tap') {
      const hours = (taps[e.cardId] ??= {});
      hours[e.hour] = (hours[e.hour] ?? 0) + 1;
    } else if (e.type === 'sentence') {
      sentences++;
      maxSentenceLength = Math.max(maxSentenceLength, e.length);
    } else newCardIds.add(e.cardId);
  }
  return { taps, sentences, maxSentenceLength, newCardIds: [...newCardIds] };
}

/** Groups events by child and day, the key of one UsageDay row. */
export function groupByDay<E extends { childId: string; date: string }>(events: readonly E[]) {
  const groups = new Map<string, { childId: string; date: string; events: E[] }>();
  for (const e of events) {
    const key = `${e.childId}|${e.date}`;
    if (!groups.has(key)) groups.set(key, { childId: e.childId, date: e.date, events: [] });
    groups.get(key)!.events.push(e);
  }
  return [...groups.values()];
}
