import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SavedStats } from '../../../../src/lib/stats';
import { checkNote, promptStats } from './note';
import { SYSTEM, USER } from './prompt';

const good =
  'Arjun communicated 214 times this week, up from 176 last week, and used 11 new words. Most of his taps came in the morning, with “I want” and “water” leading the way. Next week, try photographing something he asks for at the table and model a two-word sentence like “more banana”.';

describe('checkNote', () => {
  it('accepts three plain sentences under 70 words', () => {
    expect(checkNote(`  ${good}\n`.trim())).toBe(good);
  });

  it('counts a sentence that ends inside a closing quote', () => {
    const quoted =
      'Arjun used his board 36 times! He loves "water" and "I want." Next week, let\'s add a photo of a snack.';
    expect(checkNote(quoted)).toBe(quoted);
  });

  it('rejects the wrong number of sentences', () => {
    expect(checkNote('Arjun did well. He used water.')).toBeUndefined();
    expect(checkNote(`${good} One more thing.`)).toBeUndefined();
  });

  it('rejects 70 words or more', () => {
    const long = `${Array(30).fill('word').join(' ')}. ${Array(30).fill('word').join(' ')}. ${Array(10).fill('word').join(' ')}.`;
    expect(long.split(' ')).toHaveLength(70);
    expect(checkNote(long)).toBeUndefined();
    expect(checkNote(long.replace(' word.', '.'))).toBeDefined();
  });

  it('rejects clinical words, lists and markdown', () => {
    expect(checkNote(good.replace('used', 'showed a delay in'))).toBeUndefined();
    expect(checkNote(good.replace('11 new words', 'a deficit'))).toBeUndefined();
    expect(checkNote(good.replace('Arjun', '**Arjun**'))).toBeUndefined();
    expect(checkNote(good.replace('. Most', '.\nMost'))).toBeUndefined();
  });
});

describe('promptStats', () => {
  it('gives the model words and weekdays, not ids or dates', () => {
    const saved: SavedStats = {
      start: '2025-01-06',
      end: '2025-01-12',
      total: 65,
      previousTotal: 0,
      daily: [
        { date: '2025-01-06', count: 10 },
        { date: '2025-01-07', count: 8 },
      ],
      uniqueWords: 5,
      newWords: 3,
      sentences: 8,
      longestSentence: 4,
      topWords: [{ label: 'water', count: 21 }],
      timeOfDay: { morning: 35, afternoon: 15, evening: 15 },
      unused: [],
    };
    const p = promptStats(saved);
    expect(p.tapsPerDay).toEqual({ Mon: 10, Tue: 8 });
    expect(p.topWords).toEqual([{ word: 'water', taps: 21 }]);
    expect(JSON.stringify(p)).not.toMatch(/2025/);
  });
});

describe('prompt', () => {
  it('matches docs/ai-prompts/coach-note.md exactly', () => {
    const doc = readFileSync(
      new URL('../../../../docs/ai-prompts/coach-note.md', import.meta.url),
      'utf8',
    ).replace(/\r\n/g, '\n');
    const block = (heading: string) =>
      doc.split(`## ${heading}`)[1].match(/```text\n([\s\S]*?)\n```/)![1];
    expect(block('System')).toBe(SYSTEM);
    expect(block('User')).toBe(USER);
  });
});
