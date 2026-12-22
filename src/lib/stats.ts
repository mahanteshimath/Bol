import type { Taps } from './usage';

/** One UsageDay row, with taps already parsed: { [cardId]: { [hour]: count } }. */
export type Day = { date: string; taps: Taps; sentences: number; maxSentenceLength: number };

export type WeekStats = {
  start: string;
  end: string;
  total: number;
  daily: { date: string; count: number }[];
  uniqueWords: number;
  newWords: number;
  sentences: number;
  longestSentence: number;
  topWords: { cardId: string; count: number }[];
  timeOfDay: { morning: number; afternoon: number; evening: number };
};

/** What a Report row keeps: card ids replaced by words, and cards left unused named. */
export type SavedStats = Omit<WeekStats, 'topWords'> & {
  previousTotal: number;
  topWords: { label: string; labelLocal?: string; count: number }[];
  unused: string[];
};

/** Dates are YYYY-MM-DD in the family's own time zone, so plain string order is date order. */
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekday = (date: string) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];

/** Morning 5–11, afternoon 12–16, evening 17–4 (late nights count as evening). */
export const partOfDay = (hour: number) =>
  hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening';

const entries = (taps: Taps) =>
  Object.entries(taps).flatMap(([cardId, hours]) =>
    Object.entries(hours).map(([hour, count]) => ({ cardId, hour: Number(hour), count })),
  );

/**
 * One 7-day window, start to start+6. `days` must hold every earlier day too, so a word counts as
 * new only if the child never used it before the window.
 */
export function weekStats(days: readonly Day[], start: string): WeekStats {
  const end = addDays(start, 6);
  const inWeek = days.filter((d) => d.date >= start && d.date <= end);

  const perDay = new Map<string, number>();
  const perCard = new Map<string, number>();
  const timeOfDay = { morning: 0, afternoon: 0, evening: 0 };
  for (const day of inWeek)
    for (const { cardId, hour, count } of entries(day.taps)) {
      perDay.set(day.date, (perDay.get(day.date) ?? 0) + count);
      perCard.set(cardId, (perCard.get(cardId) ?? 0) + count);
      timeOfDay[partOfDay(hour)] += count;
    }

  const firstUse = new Map<string, string>();
  for (const day of days)
    for (const { cardId, count } of entries(day.taps))
      if (count > 0 && day.date < (firstUse.get(cardId) ?? '9999')) firstUse.set(cardId, day.date);

  return {
    start,
    end,
    total: [...perDay.values()].reduce((a, b) => a + b, 0),
    daily: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return { date, count: perDay.get(date) ?? 0 };
    }),
    uniqueWords: perCard.size,
    newWords: [...perCard.keys()].filter((id) => {
      const first = firstUse.get(id);
      return first && first >= start && first <= end;
    }).length,
    sentences: inWeek.reduce((n, d) => n + d.sentences, 0),
    longestSentence: Math.max(0, ...inWeek.map((d) => d.maxSentenceLength)),
    topWords: [...perCard]
      .map(([cardId, count]) => ({ cardId, count }))
      .sort((a, b) => b.count - a.count || a.cardId.localeCompare(b.cardId))
      .slice(0, 5),
    timeOfDay,
  };
}

/** Percent change from last week; null when there was no last week to compare with. */
export const percentChange = (total: number, previous: number) =>
  previous > 0 ? Math.round(((total - previous) / previous) * 100) : null;

/**
 * Cards nobody tapped in the 14 days ending `end`, among cards that existed for all of them. This only
 * ever suggests: the board never moves or hides a card by itself.
 */
export function unusedCardIds(
  days: readonly Day[],
  cards: readonly { id: string; createdAt: string }[],
  end: string,
) {
  const from = addDays(end, -13);
  const used = new Set(
    days.filter((d) => d.date >= from && d.date <= end).flatMap((d) => Object.keys(d.taps)),
  );
  return cards.filter((c) => !used.has(c.id) && c.createdAt.slice(0, 10) <= from).map((c) => c.id);
}

/**
 * The cards to glow at this hour: the most tapped at this hour of day over the last 14 days, at least
 * twice each so one stray tap never glows. Returns ids only; a glow changes how a card looks, never where it is.
 */
export function glowCardIds(days: readonly Day[], today: string, hour: number, limit = 3) {
  const from = addDays(today, -13);
  const counts = new Map<string, number>();
  for (const day of days)
    if (day.date >= from && day.date <= today)
      for (const e of entries(day.taps))
        if (e.hour === hour) counts.set(e.cardId, (counts.get(e.cardId) ?? 0) + e.count);
  return [...counts]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}

/** Turns one week into what is saved and shown: words instead of card ids. */
export function toSaved(
  week: WeekStats,
  previousTotal: number,
  words: ReadonlyMap<string, { label: string; labelLocal?: string }>,
  unused: readonly string[],
): SavedStats {
  const name = (id: string) => words.get(id)?.label ?? 'a card';
  return {
    ...week,
    previousTotal,
    topWords: week.topWords.map((w) => ({
      label: name(w.cardId),
      labelLocal: words.get(w.cardId)?.labelLocal,
      count: w.count,
    })),
    unused: unused.map(name),
  };
}
