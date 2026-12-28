import { describe, expect, it } from 'vitest';
import {
  canResize,
  coreIcon,
  CORE_WORDS,
  defaultTicks,
  freeCells,
  GRID_SIZES,
  seedCoreCards,
  wordKey,
} from './grid';

const card = (gridRow: number, gridCol: number, isCore = false) => ({ gridRow, gridCol, isCore });

describe('2 × 2 beginner grid', () => {
  const four = [card(0, 0), card(0, 1), card(1, 0), card(1, 1)];

  it('is the first size offered', () => {
    expect(GRID_SIZES[0]).toEqual({ columns: 2, rows: 2 });
  });

  it('is allowed when every picture card sits in the four cells, whatever the core row holds', () => {
    expect(canResize([...seedCoreCards('mr'), ...four], 2, 2)).toBe(true);
    expect(canResize(seedCoreCards('mr'), 2, 2)).toBe(true);
  });

  it('is blocked when more than 4 picture cards would not fit', () => {
    expect(canResize([...four, card(2, 0)], 2, 2)).toBe(false);
  });

  it('is blocked for even one card outside the four cells, because cards never move', () => {
    expect(canResize([card(0, 2)], 2, 2)).toBe(false);
    expect(canResize([card(2, 0)], 2, 2)).toBe(false);
  });

  it('counts hidden cards: they keep their cell', () => {
    const outside = { ...card(0, 2), hidden: true };
    expect(canResize([card(0, 0), outside], 2, 2)).toBe(false);
    const inside = { ...card(0, 0), hidden: true };
    expect(freeCells([inside], 2, 2)).not.toContainEqual({ gridRow: 0, gridCol: 0 });
  });

  it('fills its free cells in reading order', () => {
    const cell = (gridRow: number, gridCol: number) => ({ gridRow, gridCol });
    expect(freeCells(seedCoreCards('en'), 2, 2)).toEqual([
      cell(0, 0),
      cell(0, 1),
      cell(1, 0),
      cell(1, 1),
    ]);
    expect(freeCells([card(0, 1)], 2, 2)).toEqual([cell(0, 0), cell(1, 0), cell(1, 1)]);
    expect(freeCells(four, 2, 2)).toEqual([]);
  });
});

describe('seedCoreCards', () => {
  it('creates the 8 core words in a fixed row with local labels and built-in icons', () => {
    const cards = seedCoreCards('kn');
    expect(cards.map((c) => c.label)).toEqual([
      'I want',
      'more',
      'stop',
      'help',
      'all done',
      'yes',
      'no',
      'go',
    ]);
    expect(cards.every((c) => c.isCore && c.gridRow === 0)).toBe(true);
    expect(cards.map((c) => c.gridCol)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(cards[0].labelLocal).toBe('ನನಗೆ ಬೇಕು');
    expect(cards.every((c) => coreIcon(c.imageKey))).toBe(true);
  });

  it('has a local word for every language', () => {
    for (const w of CORE_WORDS) expect(Object.values(w.local).every(Boolean)).toBe(true);
  });
});

describe('freeCells', () => {
  it('fills in reading order, skipping taken cells and ignoring the core row', () => {
    const cards = [...seedCoreCards('en'), card(0, 0), card(0, 2)];
    expect(freeCells(cards, 4, 5)[0]).toEqual({ gridRow: 0, gridCol: 1 });
    expect(freeCells(cards, 4, 5)[1]).toEqual({ gridRow: 0, gridCol: 3 });
    expect(freeCells(cards, 4, 5)).toHaveLength(18);
  });

  it('returns nothing when the board is full', () => {
    const full = Array.from({ length: 12 }, (_, i) => card(Math.floor(i / 3), i % 3));
    expect(freeCells(full, 3, 4)).toEqual([]);
  });
});

describe('defaultTicks', () => {
  const onBoard = new Set(['Cup', 'water'].map(wordKey));

  it('leaves words already on the board unticked', () => {
    expect(defaultTicks(['cups', 'spoon', 'Water '], onBoard, 10)).toEqual([false, true, false]);
  });

  it('ticks no more than the board can hold', () => {
    expect(defaultTicks(['cup', 'spoon', 'jar', 'pan'], onBoard, 2)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(defaultTicks(['spoon'], onBoard, 0)).toEqual([false]);
  });
});

describe('cards never move', () => {
  it('placing new cards and growing the grid leaves every existing card where it was', () => {
    const existing = [card(0, 0), card(1, 2), card(3, 1)];
    const before = JSON.stringify(existing);

    const added = freeCells(existing, 4, 5)
      .slice(0, 5)
      .map((c) => ({ ...c, isCore: false }));
    const all = [...existing, ...added];

    expect(JSON.stringify(existing)).toBe(before);
    expect(new Set(all.map((c) => `${c.gridRow},${c.gridCol}`)).size).toBe(all.length);
    expect(canResize(all, 5, 6)).toBe(true);
    expect(freeCells(all, 5, 6)).not.toContainEqual({ gridRow: 1, gridCol: 2 });
  });

  it('refuses to shrink the grid if a card would fall off it', () => {
    expect(canResize([card(4, 0)], 3, 4)).toBe(false);
    expect(canResize([card(0, 3)], 3, 4)).toBe(false);
    expect(canResize([card(3, 2), ...seedCoreCards('hi')], 3, 4)).toBe(true);
  });
});
