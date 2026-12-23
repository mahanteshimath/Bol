import { describe, expect, it } from 'vitest';
import { csv, parseCsv, percentile, REVIEW_COLUMNS, score } from './bench-score';

describe('bench-score', () => {
  it('round-trips CSV with quotes, commas, newlines and Indic text', () => {
    const rows = [
      ['english', 'hindi'],
      ['cup, steel', 'कप "स्टील"\nदो'],
    ];
    expect(parseCsv(csv(rows))).toEqual([{ english: 'cup, steel', hindi: 'कप "स्टील"\nदो' }]);
  });

  it('counts only answered cells and splits the self-check into caught, missed and false alarms', () => {
    const [obj, hi, kn, who] = REVIEW_COLUMNS;
    const card = (flag: string, o: string, h: string) => ({
      hindi: 'कप',
      kannada: '',
      'check this word (hi)': flag,
      [obj]: o,
      [hi]: h,
      [kn]: '',
      [who]: 'r',
    });
    const s = score(
      [
        card('yes', 'n', ''),
        card('no', 'y', 'n'),
        card('yes', 'y', 'y'),
        card('no', 'y', 'y'),
        card('no', '', ''),
      ],
      [1, 2, 3, 4, 10],
    );
    expect(s.object).toEqual({ right: 3, of: 4 });
    expect(s.hindi).toEqual({ right: 2, of: 3 });
    expect(s.kannada).toEqual({ right: 0, of: 0 });
    expect(s.checkHi).toEqual({ caught: 1, missed: 1, falseAlarm: 1, rightAndClear: 1 });
    expect([s.median, s.p90, percentile([], 50)]).toEqual([3, 10, NaN]);
  });
});
