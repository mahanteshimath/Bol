import { describe, expect, it } from 'vitest';
import {
  addDays,
  glowCardIds,
  partOfDay,
  percentChange,
  toSaved,
  unusedCardIds,
  weekStats,
  type Day,
} from './stats';

// Seven days of made-up usage, Mon 6 Jan to Sun 12 Jan 2025, plus Sunday 5 Jan before the week.
// Every day: water 3 taps at 08:00, "want" 2 at 08:00 and 1 at 13:00, tv 2 at 19:00.
// Banana: 2 taps at 13:00 on Mon, Wed, Fri, Sun. Milk: 1 tap at 17:00 on Sunday only.
const START = '2025-01-06';
const history: Day[] = [
  {
    date: '2025-01-05',
    taps: { water: { 8: 1 }, want: { 8: 1 } },
    sentences: 0,
    maxSentenceLength: 0,
  },
  ...Array.from({ length: 7 }, (_, i): Day => {
    const taps: Day['taps'] = { water: { 8: 3 }, want: { 8: 2, 13: 1 }, tv: { 19: 2 } };
    if (i % 2 === 0) taps.banana = { 13: 2 };
    if (i === 6) taps.milk = { 17: 1 };
    return {
      date: addDays(START, i),
      taps,
      sentences: i === 6 ? 2 : 1,
      maxSentenceLength: i === 6 ? 4 : i === 3 ? 3 : 2,
    };
  }),
];

describe('weekStats', () => {
  const w = weekStats(history, START);

  it('counts every tap, per day and in total', () => {
    expect(w.daily.map((d) => d.count)).toEqual([10, 8, 10, 8, 10, 8, 11]);
    expect(w.daily[0].date).toBe('2025-01-06');
    expect(w.daily[6].date).toBe('2025-01-12');
    expect(w.total).toBe(65);
  });

  it('counts words, new words and sentences', () => {
    expect(w.uniqueWords).toBe(5);
    // water and want were used the day before the week; tv, banana and milk were not.
    expect(w.newWords).toBe(3);
    expect(w.sentences).toBe(8);
    expect(w.longestSentence).toBe(4);
  });

  it('ranks the top five, breaking ties by id', () => {
    expect(w.topWords).toEqual([
      { cardId: 'want', count: 21 },
      { cardId: 'water', count: 21 },
      { cardId: 'tv', count: 14 },
      { cardId: 'banana', count: 8 },
      { cardId: 'milk', count: 1 },
    ]);
  });

  it('splits taps by time of day', () => {
    expect(w.timeOfDay).toEqual({ morning: 35, afternoon: 15, evening: 15 });
    expect(w.timeOfDay.morning + w.timeOfDay.afternoon + w.timeOfDay.evening).toBe(w.total);
  });

  it('is all zeros for a week with no usage, and ignores other weeks', () => {
    const quiet = weekStats(history, '2025-02-03');
    expect(quiet.total).toBe(0);
    expect(quiet.longestSentence).toBe(0);
    expect(quiet.daily).toHaveLength(7);
    expect(weekStats(history, addDays(START, -7)).total).toBe(2);
  });

  it('sums a date that has two rows instead of dropping one', () => {
    const doubled = [...history, { ...history[1], sentences: 0, maxSentenceLength: 0 }];
    expect(weekStats(doubled, START).daily[0].count).toBe(20);
  });
});

describe('trend and time of day', () => {
  it('compares with last week', () => {
    expect(percentChange(214, 176)).toBe(22);
    expect(percentChange(65, 0)).toBeNull();
    expect(percentChange(50, 100)).toBe(-50);
  });
  it('puts hours into morning, afternoon and evening', () => {
    expect([4, 5, 11, 12, 16, 17, 23, 0].map(partOfDay)).toEqual([
      'evening',
      'morning',
      'morning',
      'afternoon',
      'afternoon',
      'evening',
      'evening',
      'evening',
    ]);
  });
});

describe('unusedCardIds', () => {
  const cards = [
    { id: 'water', createdAt: '2024-12-01T10:00:00Z' },
    { id: 'dusty', createdAt: '2024-11-01T10:00:00Z' },
    { id: 'fresh', createdAt: '2025-01-10T10:00:00Z' },
  ];
  it('suggests only cards that had 14 days to be used and were not', () => {
    expect(unusedCardIds(history, cards, '2025-01-12')).toEqual(['dusty']);
  });
});

describe('glowCardIds', () => {
  const today = '2025-01-12';
  it('changes with the time of day', () => {
    expect(glowCardIds(history, today, 8)).toEqual(['water', 'want']);
    expect(glowCardIds(history, today, 13)).toEqual(['banana', 'want']);
    expect(glowCardIds(history, today, 19)).toEqual(['tv']);
  });
  it('never glows a card tapped only once at that hour, or anything at a quiet hour', () => {
    expect(glowCardIds(history, today, 17)).toEqual([]);
    expect(glowCardIds(history, today, 3)).toEqual([]);
  });
  it('looks back 14 days only', () => {
    expect(glowCardIds(history, '2025-01-20', 8)).toEqual(['water', 'want']);
    expect(glowCardIds(history, '2025-02-10', 8)).toEqual([]);
  });
  it('caps at three', () => {
    const busy: Day = {
      date: today,
      taps: { a: { 9: 5 }, b: { 9: 4 }, c: { 9: 3 }, d: { 9: 2 } },
      sentences: 0,
      maxSentenceLength: 0,
    };
    expect(glowCardIds([busy], today, 9)).toEqual(['a', 'b', 'c']);
  });
});

describe('toSaved', () => {
  it('swaps card ids for words', () => {
    const words = new Map([
      ['want', { label: 'I want', labelLocal: 'ನನಗೆ ಬೇಕು' }],
      ['water', { label: 'water' }],
    ]);
    const saved = toSaved(weekStats(history, START), 50, words, ['dusty']);
    expect(saved.previousTotal).toBe(50);
    expect(saved.topWords[0]).toEqual({ label: 'I want', labelLocal: 'ನನಗೆ ಬೇಕು', count: 21 });
    expect(saved.topWords[2].label).toBe('a card'); // a card that has since been deleted
    expect(saved.unused).toEqual(['a card']);
  });
});
