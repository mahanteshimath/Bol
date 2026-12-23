import { describe, expect, it } from 'vitest';
import { groupByDay, localStamp, mergeUsage, type UsageEvent } from './usage';

describe('mergeUsage', () => {
  const day = { childId: 'c1', date: '2026-01-05' };
  const tap = (cardId: string, hour: number): UsageEvent => ({ type: 'tap', ...day, hour, cardId });

  it('counts taps per card per hour, sentences and the longest sentence', () => {
    const merged = mergeUsage(null, [
      tap('water', 8),
      tap('water', 8),
      tap('water', 19),
      tap('ball', 8),
      { type: 'sentence', ...day, length: 2 },
      { type: 'sentence', ...day, length: 3 },
      { type: 'newCard', ...day, cardId: 'ball' },
    ]);
    expect(merged).toEqual({
      taps: { water: { 8: 2, 19: 1 }, ball: { 8: 1 } },
      sentences: 2,
      maxSentenceLength: 3,
      newCardIds: ['ball'],
    });
  });

  it('adds onto the existing day (JSON string from the database) without mutating it', () => {
    const existing = {
      taps: JSON.stringify({ water: { 8: 5 } }),
      sentences: 4,
      maxSentenceLength: 4,
      newCardIds: ['ball'],
    };
    const before = structuredClone(existing);
    const merged = mergeUsage(existing, [
      tap('water', 8),
      { type: 'sentence', ...day, length: 2 },
      { type: 'newCard', ...day, cardId: 'ball' },
    ]);
    expect(merged).toEqual({
      taps: { water: { 8: 6 } },
      sentences: 5,
      maxSentenceLength: 4,
      newCardIds: ['ball'],
    });
    expect(existing).toEqual(before);
  });

  it('merging twice equals merging all events at once', () => {
    const a = [tap('water', 8), tap('ball', 9)];
    const b = [tap('water', 8), { type: 'sentence', ...day, length: 5 } as UsageEvent];
    expect(mergeUsage(mergeUsage(null, a), b)).toEqual(mergeUsage(null, [...a, ...b]));
  });

  it('groups events into one row per child per day', () => {
    const groups = groupByDay([
      tap('water', 8),
      { ...tap('ball', 8), date: '2026-01-06' },
      { ...tap('cup', 8), childId: 'c2' },
      tap('ball', 9),
    ]);
    expect(groups.map((g) => [g.childId, g.date, g.events.length])).toEqual([
      ['c1', '2026-01-05', 2],
      ['c1', '2026-01-06', 1],
      ['c2', '2026-01-05', 1],
    ]);
  });

  it('stamps with the local date and hour', () => {
    expect(localStamp(new Date(2026, 0, 5, 7, 30))).toEqual({ date: '2026-01-05', hour: 7 });
  });
});
