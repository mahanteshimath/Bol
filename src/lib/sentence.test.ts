import { describe, expect, it } from 'vitest';
import { MAX_SENTENCE, sentenceReducer } from './sentence';

describe('sentenceReducer', () => {
  it('adds in tap order, undoes the last card and clears', () => {
    let s = sentenceReducer<string>([], { type: 'add', item: 'I want' });
    s = sentenceReducer(s, { type: 'add', item: 'water' });
    s = sentenceReducer(s, { type: 'add', item: 'cold' });
    expect(s).toEqual(['I want', 'water', 'cold']);
    expect(sentenceReducer(s, { type: 'undo' })).toEqual(['I want', 'water']);
    expect(sentenceReducer(s, { type: 'clear' })).toEqual([]);
    expect(sentenceReducer([], { type: 'undo' })).toEqual([]);
  });

  it(`stops at ${MAX_SENTENCE} cards`, () => {
    let s: number[] = [];
    for (let i = 0; i < 10; i++) s = sentenceReducer(s, { type: 'add', item: i });
    expect(s).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
