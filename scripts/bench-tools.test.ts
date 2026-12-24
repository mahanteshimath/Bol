import { describe, expect, it } from 'vitest';
import { comparisonTable, readCost, summarize, type BenchRaw } from './bench-metrics';
import { PENDING, render, reviewSummary } from './export-review-summary';
import { formatDuration, renderTable, updateDoc } from './time-manual-baseline';

describe('export-review-summary', () => {
  const sheet = (rows: Record<string, string>[]) =>
    rows.map((r) => ({
      english: 'cup',
      hindi: 'कप',
      kannada: 'ಕಪ್',
      'check this word (hi)': 'no',
      'check this word (kn)': 'no',
      'object correct (y/n)': '',
      'Hindi name correct (y/n)': '',
      'Kannada name correct (y/n)': '',
      reviewer: '',
      ...r,
    }));

  it('says pending, with no numbers, while the review columns are empty', () => {
    expect(reviewSummary(sheet([{}, {}]))).toEqual({ pending: true });
    expect(render(reviewSummary([]))).toBe(PENDING);
    expect(PENDING).toBe('Pending human review in bench/review.csv');
  });

  it('does not count answers without a reviewer name, or a reviewer without answers', () => {
    expect(reviewSummary(sheet([{ 'Hindi name correct (y/n)': 'y' }]))).toEqual({ pending: true });
    expect(reviewSummary(sheet([{ reviewer: 'Asha' }]))).toEqual({ pending: true });
  });

  it('computes precision, recall, catch and false-flag from reviewed rows only', () => {
    const s = reviewSummary(
      sheet([
        // Kannada: wrong meaning, flagged (caught)
        {
          kannada: 'ಕಪ್ಪು',
          'check this word (kn)': 'yes',
          'object correct (y/n)': 'y',
          'Kannada name correct (y/n)': 'n',
          reviewer: 'Ravi',
        },
        // Kannada: wrong meaning, not flagged (missed)
        {
          kannada: 'ಮಚ್ಚೆ',
          english: 'knife',
          'check this word (kn)': 'no',
          'object correct (y/n)': 'y',
          'Kannada name correct (y/n)': 'n',
          reviewer: 'Ravi',
        },
        // Kannada: right loanword, flagged (false flag)
        {
          kannada: 'ಚೇರ್',
          english: 'chair',
          'check this word (kn)': 'yes',
          'object correct (y/n)': 'y',
          'Kannada name correct (y/n)': 'y',
          reviewer: 'Ravi',
        },
        // Kannada: right, not flagged
        {
          kannada: 'ಲೋಟ',
          'check this word (kn)': 'no',
          'object correct (y/n)': 'y',
          'Kannada name correct (y/n)': 'y',
          reviewer: 'Ravi',
        },
        // Hindi in Latin letters, flagged (script caught); Kannada side not reviewed
        {
          hindi: 'kaapi',
          english: 'coffee',
          'check this word (hi)': 'yes',
          'check this word (kn)': '',
          kannada: '',
          'object correct (y/n)': 'y',
          'Hindi name correct (y/n)': 'n',
          reviewer: 'Meera',
        },
        // A row nobody reviewed
        {},
      ]),
    );
    if (s.pending) throw new Error('should not be pending');
    expect(s.reviewedRows).toBe(5);
    expect(s.cards).toEqual({ hi: 1, kn: 4 });
    expect(s.meaningCatch.kn).toEqual({ hit: 1, of: 2 });
    expect(s.recall.kn).toEqual({ hit: 1, of: 2 });
    expect(s.precision.kn).toEqual({ hit: 1, of: 2 });
    expect(s.falseFlag.kn).toEqual({ hit: 1, of: 2 });
    expect(s.loanwordFalseFlag.kn).toEqual({ hit: 1, of: 1 });
    expect(s.scriptCatch.hi).toEqual({ hit: 1, of: 1 });
    expect(render(s)).toContain('1/2 (50.0%)');
  });
});

describe('time-manual-baseline', () => {
  it('formats minutes and seconds', () => {
    expect(formatDuration(83.4)).toBe('1:23.4 (83.4 s)');
    expect(formatDuration(9.04)).toBe('0:09.0 (9.0 s)');
  });

  it('shows "not yet" for a run that was not timed and never invents a time', () => {
    expect(renderTable([])).toContain('not yet');
    const t = renderTable([
      {
        who: 'Asha',
        phone: 'Pixel 7',
        date: '2027-01-05',
        snap: { seconds: 20, added: 5, fixed: 1 },
      },
    ]);
    expect(t).toContain(
      '| Asha | Pixel 7 | not yet | 0:20.0 (20.0 s) (5 added, 1 fixed) | 2027-01-05 |',
    );
  });

  it('rewrites only the marked block', () => {
    const doc = 'a\n<!-- manual-baseline -->\nold\n<!-- /manual-baseline -->\nb';
    expect(updateDoc(doc, 'NEW')).toBe(
      'a\n<!-- manual-baseline -->\nNEW\n<!-- /manual-baseline -->\nb',
    );
    expect(updateDoc('no markers', 'NEW')).toBeUndefined();
  });
});

describe('bench-metrics', () => {
  const run = (cards: [string, string, boolean][], seconds = 5) => ({
    seconds,
    cards: cards.map(([label, labelLocal, doubtful]) => ({ label, labelLocal, doubtful })),
  });
  const pre = [
    {
      file: 'a.jpg',
      english: 'cup',
      hindi: 'कप',
      kannada: 'ಕಪ್ಪು',
      'Hindi name correct (y/n)': 'y',
      'Kannada name correct (y/n)': 'n',
      'suggested Hindi': '',
      'suggested Kannada': 'ಲೋಟ',
    },
    {
      file: 'a.jpg',
      english: 'chair',
      hindi: 'kursi',
      kannada: 'ಚೇರ್',
      'Hindi name correct (y/n)': 'n',
      'Kannada name correct (y/n)': 'y',
      'suggested Hindi': 'कुर्सी',
      'suggested Kannada': '',
    },
  ];
  const raw = (kn: [string, string, boolean][], hi: [string, string, boolean][]): BenchRaw => ({
    date: '2026-12-24T00:00:00Z',
    scenes: [{ file: 'a.jpg', category: 'x', region: 'india', hi: run(hi), kn: run(kn) }],
  });

  it('counts script, wrong-meaning and false flags against the pre-check', () => {
    const s = summarize(
      raw(
        [
          ['cup', 'ಕಪ್ಪು', true],
          ['chair', 'ಚೇರ್', false],
        ],
        [
          ['cup', 'कप', false],
          ['chair', 'kursi', true],
        ],
      ),
      pre,
    );
    expect(s.indianScenes).toBe(1);
    expect(s.script).toEqual({ hit: 1, of: 1 });
    expect(s.meaning).toEqual({ hit: 1, of: 1 });
    expect(s.validFalseFlag).toEqual({ hit: 0, of: 2 });
    expect(s.loanwordFalseFlag).toEqual({ hit: 0, of: 2 }); // ಚೇರ್ and कप are on the list
    expect(s.unreferenced).toEqual([]);
  });

  it('a word equal to the pre-check correction counts as right; unknown words are listed, not counted', () => {
    const s = summarize(
      raw(
        [
          ['cup', 'ಲೋಟ', true],
          ['bowl', 'ಬೌಲ್', true],
        ],
        [['chair', 'कुर्सी', false]],
      ),
      pre,
    );
    expect(s.validFalseFlag).toEqual({ hit: 1, of: 2 });
    expect(s.unreferenced).toHaveLength(1);
  });

  it('sums tokens from the function logs inside the window and prices them', () => {
    const line = (t: string, extra = {}) =>
      JSON.stringify({
        timestamp: t,
        message: JSON.stringify({
          event: 'makeCards',
          mode: 'scene',
          tokens: { inputTokens: 1000, outputTokens: 100 },
          glossTokens: { inputTokens: 100, outputTokens: 20 },
          ...extra,
        }),
      });
    const cost = readCost(
      'production',
      new Date('2026-12-24T10:00:00Z'),
      new Date('2026-12-24T11:00:00Z'),
      2,
      2,
      [
        line('2026-12-24T10:05:00Z', {
          nounTokens: { inputTokens: 100, outputTokens: 30 },
          checkTokens: { inputTokens: 500, outputTokens: 10 },
        }),
        line('2026-12-24T10:06:00Z'),
        line('2026-12-24T09:00:00Z'), // before the window
      ],
    );
    expect(cost.events).toBe(2);
    expect(cost.inputTokens).toBe(2000 + 200 + 100 + 500);
    expect(cost.checkTokensLogged).toBe(true);
    // (2 scene calls + 2 bench calls) × $0.001, plus Nova tokens
    expect(cost.usd.rekognition).toBeCloseTo(0.004, 6);
    expect(cost.usd.verifyPerScene).toBeCloseTo((300 * 0.00006 + 70 * 0.00024) / 1000 / 2, 8);
  });

  it('renders the Step 14 vs Step 15 table with every requested measure', () => {
    const s = summarize(raw([['cup', 'ಕಪ್ಪು', true]], [['cup', 'कप', false]]), pre);
    const table = comparisonTable([
      ['Step 14', s],
      ['Step 15', s],
    ]);
    for (const m of [
      'Total scenes',
      'Indian household scenes',
      'Cards suggested',
      'Cards per scene',
      'median / p90',
      'Exact cost',
      'Script-error catch',
      'Wrong-meaning catch',
      'false alarm',
    ])
      expect(table).toContain(m);
  });
});
