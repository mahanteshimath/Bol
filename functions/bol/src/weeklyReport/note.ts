import { weekday, type SavedStats } from '../../../../src/lib/stats';

/** The week as the model sees it: words and counts, no ids and no dates. */
export function promptStats(s: SavedStats) {
  return {
    totalTaps: s.total,
    newWords: s.newWords,
    differentWordsUsed: s.uniqueWords,
    sentencesOfTwoOrMoreCards: s.sentences,
    longestSentence: s.longestSentence,
    topWords: s.topWords.map((w) => ({ word: w.label, taps: w.count })),
    tapsByTimeOfDay: s.timeOfDay,
    tapsPerDay: Object.fromEntries(s.daily.map((d) => [weekday(d.date), d.count])),
  };
}

const CLINICAL =
  /\b(delay\w*|deficit\w*|diagnos\w*|disorder\w*|disabilit\w*|autis\w*|symptom\w*|regress\w*)\b/i;

/**
 * The prompt asks for exactly three plain sentences under 70 words and no clinical words. A model
 * can slip, so the rules are checked here; returns the cleaned note, or undefined if it breaks one.
 */
export function checkNote(text: string): string | undefined {
  const note = text.trim();
  if (/[\n*#_`]/.test(note) || CLINICAL.test(note)) return undefined;
  // A sentence can end inside a closing quote: ..."I want." Next week...
  const sentences = note.split(/(?<=[.!?]["'”’)]?)\s+/).filter(Boolean);
  const words = note.split(/\s+/).length;
  return sentences.length === 3 && words < 70 ? note : undefined;
}
