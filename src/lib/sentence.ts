export const MAX_SENTENCE = 6;

export type SentenceAction<T> = { type: 'add'; item: T } | { type: 'undo' } | { type: 'clear' };

/** The sentence strip: up to 6 cards in tap order. A tap on a full strip is ignored. */
export function sentenceReducer<T>(state: readonly T[], action: SentenceAction<T>): T[] {
  switch (action.type) {
    case 'add':
      return state.length < MAX_SENTENCE ? [...state, action.item] : [...state];
    case 'undo':
      return state.slice(0, -1);
    case 'clear':
      return [];
  }
}
