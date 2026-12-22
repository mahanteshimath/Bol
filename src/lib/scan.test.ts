import { describe, expect, it } from 'vitest';
import { press, START, step, type ScanState } from './scan';

const rows = [1, 4, 3]; // e.g. HELP, a core row of 4, a board row of 3

describe('switch scanning', () => {
  it('steps down the rows and wraps to the top', () => {
    let s = START;
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) seen.push((s = step(s, rows)).row);
    expect(seen).toEqual([1, 2, 0, 1]);
  });

  it('enters a row on press, then picks the highlighted item on the next press', () => {
    const inRow = press({ row: 1, item: null, loops: 0 }, rows);
    expect(inRow.pick).toBeUndefined();
    const s = step(step(inRow.state, rows), rows);
    expect(press(s, rows)).toEqual({ state: START, pick: [1, 2] });
  });

  it('picks a one-target row straight away', () => {
    expect(press(START, rows).pick).toEqual([0, 0]);
  });

  it('goes back to rows after two passes along a row with no press', () => {
    let s: ScanState = { row: 2, item: 0, loops: 0 };
    for (let i = 0; i < 5; i++) s = step(s, rows);
    expect(s).toEqual({ row: 2, item: 2, loops: 1 });
    expect(step(s, rows)).toEqual({ row: 2, item: null, loops: 0 });
  });

  it('starts over when the rows change under it', () => {
    expect(step({ row: 5, item: 1, loops: 0 }, rows)).toEqual(START);
    expect(press({ row: 5, item: null, loops: 0 }, rows)).toEqual({ state: START });
  });
});
