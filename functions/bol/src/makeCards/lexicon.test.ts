import { describe, expect, it } from 'vitest';
import { LEXICON_LABELS, lexiconVerdict, lexiconWords } from './lexicon';
import {
  backTranslateCheck,
  checkScript,
  inScript,
  sameThing,
  type Box,
  type Suggestion,
} from './logic';

const box: Box = { left: 0, top: 0, width: 0.1, height: 0.1 };
const card = (label: string, labelLocal: string, doubtful = false): Suggestion => ({
  box,
  label,
  labelLocal,
  category: 'things',
  confidence: 0.9,
  doubtful,
});
const LANGS = ['kn', 'hi', 'ta', 'te', 'mr'] as const;
const never = async () => {
  throw new Error('Nova must not be called');
};

describe('lexicon data', () => {
  it('has only words in the board language script, for every label and language', () => {
    for (const label of LEXICON_LABELS)
      for (const lang of LANGS)
        for (const w of lexiconWords(label, lang))
          expect(inScript(w, lang), `${lang} ${label} ${w}`).toBe(true);
  });

  it('covers at least 70 household labels, and every label in all five languages', () => {
    expect(LEXICON_LABELS.length).toBeGreaterThanOrEqual(70);
    for (const label of LEXICON_LABELS)
      for (const lang of LANGS)
        expect(lexiconWords(label, lang).length, `${lang} ${label}`).toBeGreaterThan(0);
  });

  it('does not hold the wrong-sense words (colour, verb, chart) as words for the object', () => {
    const wrong: [string, string, string][] = [
      ['cup', 'kn', 'ಕಪ್ಪು'],
      ['table', 'hi', 'तालिका'],
      ['table', 'hi', 'सारणी'],
      ['table', 'te', 'పట్టిక'],
      ['table', 'mr', 'तक्ता'],
      ['table', 'ta', 'அட்டவணை'],
      ['ball', 'ta', 'பால்'],
      ['ball', 'mr', 'बाळ'],
      ['chair', 'hi', 'सभापति'],
      ['bed', 'hi', 'सोना'],
      ['glass', 'kn', 'ಗಾಜು'],
      ['glass', 'hi', 'कांच'],
    ];
    for (const [label, lang, word] of wrong)
      expect(lexiconVerdict(word, label, lang).kind, `${lang} ${label} ${word}`).toBe('replace');
  });

  it('keeps the held-out labels out of the lexicon, so they test the fallback path', () => {
    for (const label of ['umbrella', 'comb', 'key', 'lamp', 'mirror', 'watch', 'pillow', 'blanket'])
      for (const lang of LANGS) expect(lexiconVerdict('x', label, lang).kind).toBe('unknown');
  });
});

describe('lexicon word choices from the AI-assisted review (24 Dec 2026)', () => {
  it('prefers the everyday Kannada ಗಿಡ for plant and still accepts the formal ಸಸ್ಯ', () => {
    expect(lexiconVerdict('ಗಿಡ', 'plant', 'kn').kind).toBe('known');
    expect(lexiconVerdict('ಸಸ್ಯ', 'plant', 'kn').kind).toBe('known');
    expect(lexiconVerdict('ಸಸ್ಯ', 'potted plant', 'kn').kind).toBe('known');
    expect(lexiconVerdict('पौधा', 'plant', 'hi').kind).toBe('known');
  });

  it('accepts ಜಗ್ and ಹೂಜಿ for a pitcher, and पैन and तवा for a pan', () => {
    for (const w of ['ಜಗ್', 'ಪಿಚರ್', 'ಹೂಜಿ']) expect(lexiconVerdict(w, 'pitcher', 'kn').kind).toBe('known');
    for (const w of ['कड़ाही', 'पैन', 'तवा']) expect(lexiconVerdict(w, 'pan', 'hi').kind).toBe('known');
  });
});

describe('lexicon check on a card', () => {
  it('accepts a listed word and a loanword without calling Nova', async () => {
    const out = await backTranslateCheck(
      [card('chair', 'ಕುರ್ಚಿ'), card('chair', 'ಚೇರ್'), card('water bottle', 'ಬಾಟಲ್')],
      'kn',
      never,
      never,
    );
    expect(out.map((c) => [c.labelLocal, c.doubtful, c.wordNote])).toEqual([
      ['ಕುರ್ಚಿ', false, undefined],
      ['ಚೇರ್', false, undefined],
      ['ಬಾಟಲ್', false, undefined],
    ]);
  });

  it('replaces a wrong-sense word by the lexicon word in all five languages, with no Nova call', async () => {
    const traps: [string, string, string][] = [
      ['kn', 'cup', 'ಕಪ್ಪು'],
      ['hi', 'table', 'सारणी'],
      ['hi', 'bed', 'सोना'],
      ['ta', 'ball', 'பால்'],
      ['ta', 'table', 'அட்டவணை'],
      ['te', 'table', 'పట్టిక'],
      ['te', 'plate', 'ఎరుపు'],
      ['mr', 'cup', 'काळा'],
      ['mr', 'ball', 'बाळ'],
      ['mr', 'table', 'तक्ता'],
    ];
    for (const [lang, label, word] of traps) {
      const [c] = await backTranslateCheck([card(label, word)], lang, never, never);
      expect(c.wordNote, `${lang} ${label}`).toBe('fixed');
      expect(c.replaced).toBe(word);
      expect(c.doubtful).toBe(false);
      expect(lexiconWords(label, lang)).toContain(
        c.labelLocal.normalize('NFC').replace(/\u093C/g, ''),
      );
      expect(inScript(c.labelLocal, lang)).toBe(true);
    }
  });

  it('fills an empty word and replaces Hindi typed in Latin letters, from the lexicon', async () => {
    const out = await backTranslateCheck(
      [card('cup', ''), card('coffee', 'kaapi'), card('pitcher', 'pitchar')],
      'hi',
      never,
      never,
    );
    expect(out.map((c) => [c.labelLocal, c.doubtful])).toEqual([
      ['कप', false],
      ['कॉफी', false],
      ['जग', false],
    ]);
    // After the script check nothing is left in Latin letters.
    expect(checkScript(out, 'hi').every((c) => !c.doubtful)).toBe(true);
  });

  it('keeps a doubt the vision self-check already raised, even when the word is replaced', async () => {
    const [c] = await backTranslateCheck([card('cup', 'ಕಪ್ಪು', true)], 'kn', never, never);
    expect(c.doubtful).toBe(true);
    expect(c.labelLocal).toBe('ಕಪ್');
  });

  it('does not rewrite a multi-word label by its last word', async () => {
    // "apple juice" is not "juice": the word is not replaced, and a listed head word is still accepted.
    const [a] = await backTranslateCheck(
      [card('apple juice', 'ಸೇಬಿನ ರಸ')],
      'kn',
      async () => ['apple juice'],
      async () => [''],
    );
    expect(a.labelLocal).toBe('ಸೇಬಿನ ರಸ');
    expect(a.wordNote).toBeUndefined();
    const [b] = await backTranslateCheck([card('apple juice', 'ಜ್ಯೂಸ್')], 'kn', never, never);
    expect(b.doubtful).toBe(false);
  });

  it('works with no Nova at all (quota spent) for labels in the lexicon', async () => {
    const out = await backTranslateCheck(
      [card('cup', 'ಕಪ್ಪು'), card('knife', 'ಮಚ್ಚೆ')],
      'kn',
      async () => undefined,
      async () => undefined,
    );
    expect(out.map((c) => c.labelLocal)).toEqual(['ಕಪ್', 'ಚಾಕು']);
  });
});

describe('Translate is a second opinion on the words Nova doubts', () => {
  const nova = (glosses: string[]) => async () => glosses;
  const second =
    (glosses: string[], asked: string[][] = []) =>
    async (words: string[]) => {
      asked.push(words);
      return glosses;
    };
  const none = async () => ['', '', ''];

  it('accepts a word when Translate reads it back as the label, and keeps a word neither reader accepts', async () => {
    const asked: string[][] = [];
    const out = await backTranslateCheck(
      [card('comb', 'ಬಾಚಣಿಗೆ'), card('umbrella', 'ಛತ್ರಿ'), card('key', 'ಮುಖ್ಯ')],
      'kn',
      nova(['unknown', 'umbrella', 'main']),
      none,
      { second: second(['comb', 'important'], asked) },
    );
    expect(out.map((c) => [c.labelLocal, c.doubtful])).toEqual([
      ['ಬಾಚಣಿಗೆ', false],
      ['ಛತ್ರಿ', false],
      ['', true],
    ]);
    // Only the two words Nova doubted went to Translate, not the one Nova accepted.
    expect(asked).toEqual([['ಬಾಚಣಿಗೆ', 'ಮುಖ್ಯ']]);
  });

  it('is not called at all when Nova accepts every word, or the lexicon knows them', async () => {
    let calls = 0;
    const spy = async () => (calls++, ['x']);
    await backTranslateCheck([card('umbrella', 'ಛತ್ರಿ')], 'kn', nova(['umbrella']), none, {
      second: spy,
    });
    await backTranslateCheck([card('cup', 'ಕಪ್ಪು')], 'kn', never, none, { second: spy });
    expect(calls).toBe(0);
  });

  it('keeps the doubt when Translate cannot run, and never clears a colour or verb sense', async () => {
    const down = await backTranslateCheck([card('key', 'ಮುಖ್ಯ')], 'kn', nova(['main']), none, {
      second: async () => undefined,
    });
    expect(down[0].doubtful).toBe(true);
    const guarded = await backTranslateCheck(
      [card('key', 'ಮುಖ್ಯ')],
      'kn',
      nova(['black']),
      async () => ['ಮುಖ್ಯ'],
      { second: second(['to lock']) },
    );
    expect(guarded[0].doubtful).toBe(true);
  });

  it('does not let Translate accept a word Nova read as a verb or a colour', async () => {
    const out = await backTranslateCheck(
      [card('watch', 'पाहणे'), card('cup', 'काळा')],
      'mr',
      nova(['watch (to look at)', 'black']),
      none,
      { second: second(['Watch', 'cup']), lexicon: false },
    );
    expect(out.map((c) => c.doubtful)).toEqual([true, true]);
  });

  it('matches compounds and close synonyms the readers really return', async () => {
    const out = await backTranslateCheck(
      [card('watch', 'ಕೈಗಡಿಯಾರ'), card('pillow', 'ಉಶಿ'), card('blanket', 'ಹೊದಿಕೆ')],
      'mr',
      nova(['wristwatch', 'Cushion', 'cover']),
      none,
      { second: second(['wrapper']) },
    );
    expect(out.map((c) => c.doubtful)).toEqual([false, false, true]);
  });
});

describe('English fallback for labels the lexicon does not know', () => {
  it('shows English and asks the parent when the word is still in doubt', async () => {
    const [c] = await backTranslateCheck(
      [card('key', 'ಮುಖ್ಯ')],
      'kn',
      async () => ['main'],
      async () => ['ಕೀ'],
    );
    expect(c).toMatchObject({
      labelLocal: '',
      replaced: 'ಮುಖ್ಯ',
      wordNote: 'english',
      doubtful: true,
    });
  });

  it('keeps a word Nova reads back correctly', async () => {
    const [c] = await backTranslateCheck(
      [card('umbrella', 'ಛತ್ರಿ')],
      'kn',
      async () => ['umbrella'],
      never,
    );
    expect(c.labelLocal).toBe('ಛತ್ರಿ');
    expect(c.doubtful).toBe(false);
  });

  it('keeps the word and the badge off when Nova cannot run (quota spent)', async () => {
    const [c] = await backTranslateCheck(
      [card('umbrella', 'ಛತ್ರಿ')],
      'kn',
      async () => undefined,
      async () => undefined,
    );
    expect(c.labelLocal).toBe('ಛತ್ರಿ');
    expect(c.doubtful).toBe(false);
  });

  it('script check blanks a wrong-script word on an unknown label, and a Romanized one too', () => {
    const out = checkScript(
      [card('umbrella', 'chhata'), card('comb', 'ਕੰਘੀ'), card('lamp', 'दीया')],
      'hi',
    );
    expect(out.map((c) => [c.labelLocal, c.doubtful, c.wordNote])).toEqual([
      ['', true, 'english'],
      ['', true, 'english'],
      ['दीया', false, undefined],
    ]);
    expect(out[0].replaced).toBe('chhata');
  });

  it('English boards are untouched', async () => {
    const [c] = await backTranslateCheck([card('cup', 'cup')], 'en', never, never);
    expect(c.labelLocal).toBe('cup');
  });
});

describe('sameThing', () => {
  it('treats a verb gloss as a different sense, and a compound ending in the label as the thing', () => {
    expect(sameThing('to watch', 'watch')).toBe(false);
    expect(sameThing('To look at', 'watch')).toBe(false);
    expect(sameThing('watch (to look at)', 'watch')).toBe(false);
    expect(sameThing('wristwatch', 'watch')).toBe(true);
    expect(sameThing('Cushion', 'pillow')).toBe(true);
    expect(sameThing('to', 'to')).toBe(true);
  });
});
