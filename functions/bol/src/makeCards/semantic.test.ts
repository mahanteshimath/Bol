import { describe, expect, it } from 'vitest';
import {
  backTranslateCheck,
  checkScript,
  parseWordList,
  sameSpelling,
  withQuota,
  type Box,
  type Suggestion,
} from './logic';
import { isLoanword, LOANWORD_LABELS, loanwordsFor, normalizeWord } from './loanwords';

const box: Box = { left: 0, top: 0, width: 0.1, height: 0.1 };
const card = (label: string, labelLocal: string): Suggestion => ({
  box,
  label,
  labelLocal,
  category: 'things',
  confidence: 0.9,
  doubtful: false,
});
/** The gloss and re-prompt path on its own (the household lexicon off), as in Step 15. */
const glossCheck = (
  cards: Parameters<typeof backTranslateCheck>[0],
  language: string,
  translate: Parameters<typeof backTranslateCheck>[2],
  suggest?: Parameters<typeof backTranslateCheck>[3],
) => backTranslateCheck(cards, language, translate, suggest, { lexicon: false });

type Lang = 'kn' | 'hi' | 'ta' | 'te' | 'mr';

// What a literal dictionary gloss says for a real word used in the wrong sense. These stand in for
// Nova's reply so the tests are repeatable; scripts/bench-words.ts measures the real model.
const TRAPS: { lang: Lang; label: string; word: string; gloss: string }[] = [
  { lang: 'kn', label: 'cup', word: 'ಕಪ್ಪು', gloss: 'black' },
  { lang: 'kn', label: 'knife', word: 'ಮಚ್ಚೆ', gloss: 'mole' },
  { lang: 'hi', label: 'bed', word: 'सोना', gloss: 'to sleep' },
  { lang: 'hi', label: 'ball', word: 'बाल', gloss: 'hair' },
  { lang: 'hi', label: 'plate', word: 'खाना', gloss: 'food' },
  { lang: 'ta', label: 'cup', word: 'குடி', gloss: 'to drink' },
  { lang: 'ta', label: 'cup', word: 'கறுப்பு', gloss: 'black' },
  { lang: 'te', label: 'cup', word: 'నలుపు', gloss: 'black' },
  { lang: 'te', label: 'plate', word: 'ఎరుపు', gloss: 'red' },
  { lang: 'mr', label: 'cup', word: 'काळा', gloss: 'black' },
  { lang: 'mr', label: 'plate', word: 'खाणे', gloss: 'to eat' },
];
// The one everyday word the re-prompt would return for the physical object.
const EVERYDAY: Record<string, string> = {
  'kn|cup': 'ಕಪ್',
  'kn|knife': 'ಚಾಕು',
  'hi|bed': 'बिस्तर',
  'hi|ball': 'गेंद',
  'hi|plate': 'थाली',
  'ta|cup': 'கப்',
  'te|cup': 'కప్పు',
  'te|plate': 'ప్లేట్',
  'mr|cup': 'कप',
  'mr|plate': 'ताट',
};
const glossOf = (cards: typeof TRAPS) => async (words: string[]) =>
  words.map((w) => cards.find((t) => t.word === w)?.gloss ?? 'unknown');
const suggestFor =
  (lang: string, seen: string[][] = []) =>
  async (objects: string[]) => {
    seen.push(objects);
    return objects.map((o) => EVERYDAY[`${lang}|${o}`] ?? '');
  };

describe('polysemy traps: a real word in the wrong sense stays flagged', () => {
  for (const lang of ['kn', 'hi', 'ta', 'te', 'mr'] as const)
    it(`${lang}: colour, verb and body-part senses keep "check this word"`, async () => {
      const traps = TRAPS.filter((t) => t.lang === lang);
      expect(traps.length).toBeGreaterThan(0);
      const seen: string[][] = [];
      const out = await glossCheck(
        traps.map((t) => card(t.label, t.word)),
        lang,
        glossOf(traps),
        suggestFor(lang, seen),
      );
      expect(out.map((c) => c.doubtful)).toEqual(traps.map(() => true));
      // One re-prompt for the whole scene, asking only for the physical objects: the doubted
      // words are not in the question.
      expect(seen).toEqual([traps.map((t) => t.label)]);
    });

  it('catches every trap in all five languages (the measured catch rate for these words is 100%)', async () => {
    let caught = 0;
    for (const t of TRAPS) {
      const [c] = await glossCheck(
        [card(t.label, t.word)],
        t.lang,
        glossOf([t]),
        suggestFor(t.lang),
      );
      if (c.doubtful) caught++;
    }
    expect(caught).toBe(TRAPS.length);
  });

  it('drops the doubt when the word is the everyday word for the object', async () => {
    // The gloss "wok" doesn't say "pan", but ಬಾಣಲೆ is what families call it.
    const out = await glossCheck(
      [card('pan', 'ಬಾಣಲೆ'), card('cup', 'ಕಪ್ಪು')],
      'kn',
      async () => ['wok', 'black'],
      async () => ['ಬಾಣಲೆ', 'ಕಪ್'],
    );
    expect(out.map((c) => c.doubtful)).toEqual([false, true]);
  });

  it('keeps the badge when the re-prompt cannot run or returns nothing', async () => {
    const cards = [card('cup', 'ಕಪ್ಪು')];
    const gloss = async () => ['black'];
    expect((await glossCheck(cards, 'kn', gloss, async () => undefined))[0].doubtful).toBe(true);
    expect((await glossCheck(cards, 'kn', gloss, async () => ['']))[0].doubtful).toBe(true);
    expect((await glossCheck(cards, 'kn', gloss))[0].doubtful).toBe(true);
  });

  it('does not re-prompt when nothing is doubted, and never for an empty word', async () => {
    let calls = 0;
    const suggest = async () => (calls++, []);
    await glossCheck([card('cup', 'ಲೋಟ')], 'kn', async () => ['glass'], suggest);
    const out = await glossCheck([card('cup', '')], 'kn', async () => [], suggest);
    expect(calls).toBe(0);
    expect(out[0].doubtful).toBe(true);
  });

  it('reads the everyday-word JSON only when it has one string per object', () => {
    expect(parseWordList('```json\n{"words":["ಕಪ್","ಚಾಕು"]}\n```', 2)).toEqual(['ಕಪ್', 'ಚಾಕು']);
    expect(parseWordList('{"words":["a"]}', 2)).toBeUndefined();
    expect(parseWordList('{"words":[["a"],["b"]]}', 2)).toBeUndefined();
    expect(parseWordList('nope', 1)).toBeUndefined();
  });

  it('never clears a colour or verb sense, even when the model echoes the word back', async () => {
    // Real Nova Lite reply on 24 Dec 2026: for "cup" in Kannada it returned ಕಪ್ಪು, the word for black.
    const out = await glossCheck(
      [card('cup', 'ಕಪ್ಪು'), card('scissors', 'ಕತ್ತರಿಸು'), card('bag', 'ಸಾಗಿಸು')],
      'kn',
      async () => ['black', 'to cut', 'to carry'],
      async () => ['ಕಪ್ಪು', 'ಕತ್ತರಿಸು', 'ಸಾಗಿಸು'],
    );
    expect(out.map((c) => c.doubtful)).toEqual([true, true, true]);
  });

  it('accepts a shorter name for the same thing, but not a different word', () => {
    expect(sameSpelling('टिफिन', 'टिफिन बॉक्स')).toBe(true);
    expect(sameSpelling('ಟಿಫಿನ್ ಬಾಕ್ಸ್', 'ಟಿಫಿನ್')).toBe(true);
    expect(sameSpelling('कॉफ़ी', 'कॉफी')).toBe(true);
    expect(sameSpelling('ಕಪ್ಪು', 'ಕಪ್')).toBe(false);
    expect(sameSpelling('ಬಾಲ್', 'ಬಾಲ')).toBe(false);
    expect(sameSpelling('', 'ಕಪ್')).toBe(false);
  });

  it('clears a loanword that is not on the list when the model gives the same or a longer name', async () => {
    const out = await glossCheck(
      [card('tiffin box', 'टिफिन')],
      'hi',
      async () => ['lunchbox'],
      async () => ['टिफिन बॉक्स'],
    );
    expect(out[0].doubtful).toBe(false);
  });
});

describe('everyday loanwords are not false-flagged', () => {
  const COMMON: Record<Lang, [label: string, word: string][]> = {
    kn: [
      ['chair', 'ಚೇರ್'],
      ['cup', 'ಕಪ್'],
      ['glass', 'ಗ್ಲಾಸ್'],
      ['plate', 'ಪ್ಲೇಟ್'],
      ['bottle', 'ಬಾಟಲ್'],
      ['table', 'ಟೇಬಲ್'],
      ['phone', 'ಫೋನ್'],
    ],
    hi: [
      ['chair', 'चेयर'],
      ['cup', 'कप'],
      ['glass', 'ग्लास'],
      ['plate', 'प्लेट'],
      ['bottle', 'बोतल'],
      ['table', 'टेबल'],
      ['phone', 'फोन'],
    ],
    ta: [
      ['chair', 'சேர்'],
      ['cup', 'கப்'],
      ['glass', 'கிளாஸ்'],
      ['plate', 'பிளேட்'],
      ['bottle', 'பாட்டில்'],
      ['table', 'டேபிள்'],
      ['phone', 'போன்'],
    ],
    te: [
      ['chair', 'చైర్'],
      ['cup', 'కప్'],
      ['glass', 'గ్లాస్'],
      ['plate', 'ప్లేట్'],
      ['bottle', 'బాటిల్'],
      ['table', 'టేబుల్'],
      ['phone', 'ఫోన్'],
    ],
    mr: [
      ['chair', 'चेअर'],
      ['cup', 'कप'],
      ['glass', 'ग्लास'],
      ['plate', 'प्लेट'],
      ['bottle', 'बाटली'],
      ['table', 'टेबल'],
      ['phone', 'फोन'],
    ],
  };
  // A gloss of "unknown" or a lookalike is the worst case: Nova's real answers for ಚೇರ್ and ಪಿಚರ್.
  const hostile = (sent: string[][]) => async (words: string[]) => (
    sent.push(words),
    words.map(() => 'unknown')
  );

  for (const lang of ['kn', 'hi', 'ta', 'te', 'mr'] as const)
    it(`${lang}: chair, cup, glass, plate, bottle, table and phone pass without a Nova call`, async () => {
      const sent: string[][] = [];
      const cards = COMMON[lang].map(([label, word]) => card(label, word));
      const out = await glossCheck(cards, lang, hostile(sent), async () => []);
      expect(out.map((c) => c.doubtful)).toEqual(cards.map(() => false));
      expect(sent).toEqual([]); // not even sent: no cost, no chance of a false flag
    });

  it('accepts every word on the list for its own label and language', () => {
    for (const label of LOANWORD_LABELS)
      for (const lang of ['kn', 'hi', 'ta', 'te', 'mr'])
        for (const word of loanwordsFor(label, lang))
          expect(isLoanword(word, label, lang)).toBe(true);
  });

  it('matches compound labels by their last word and ignores joiners and the nukta', () => {
    expect(isLoanword('ಬಾಟಲ್', 'water bottle', 'kn')).toBe(true);
    expect(isLoanword('ಕಪ್', 'coffee cups', 'kn')).toBe(true);
    expect(isLoanword('ಚೇ\u200Dರ್', 'chair', 'kn')).toBe(true);
    expect(isLoanword('कॉफ़ी', 'coffee', 'hi')).toBe(true); // with nukta
    expect(isLoanword('कॉफी', 'coffee', 'hi')).toBe(true); // without
    expect(normalizeWord(' चेयर\u200C ')).toBe('चेयर');
  });

  it('does not accept look-alikes, other labels, other languages or Latin letters', () => {
    expect(isLoanword('ಕಪ್ಪು', 'cup', 'kn')).toBe(false); // "black"
    expect(isLoanword('பால்', 'ball', 'ta')).toBe(false); // "milk"
    expect(isLoanword('ಬಾನಾನ', 'banana', 'kn')).toBe(false); // not a real word
    expect(isLoanword('ಕಪ್', 'chair', 'kn')).toBe(false); // right word, wrong object
    expect(isLoanword('चेयर', 'chair', 'kn')).toBe(false); // Devanagari on a Kannada board
    expect(isLoanword('chair', 'chair', 'kn')).toBe(false);
    expect(isLoanword('', 'chair', 'kn')).toBe(false);
    for (const label of LOANWORD_LABELS)
      for (const lang of ['kn', 'hi', 'ta', 'te', 'mr'])
        expect(isLoanword(label, label, lang)).toBe(false);
  });

  it('keeps a wrong word flagged when it is next to loanwords', async () => {
    const out = await glossCheck(
      [card('chair', 'ಚೇರ್'), card('cup', 'ಕಪ್ಪು'), card('bottle', 'ಬಾಟಲ್')],
      'kn',
      async () => ['black'],
      async () => ['ಕಪ್'],
    );
    expect(out.map((c) => c.doubtful)).toEqual([false, true, false]);
  });
});

describe('wrong script and Romanized words are always flagged', () => {
  const WRONG: [lang: string, label: string, word: string][] = [
    ['hi', 'coffee', 'kaapi'], // Hindi typed in Latin letters
    ['hi', 'pancake', 'pankeik'],
    ['hi', 'pitcher', 'pitchar'],
    ['hi', 'water', 'ਪਾਣੀ'], // Gurmukhi on a Hindi board
    ['hi', 'cup', 'ಕಪ್'], // Kannada script on a Hindi board
    ['kn', 'chair', 'chair'],
    ['kn', 'cup', 'कप'], // Devanagari on a Kannada board
    ['ta', 'cup', 'kappu'],
    ['te', 'plate', 'plate'],
    ['mr', 'cup', 'cup'],
    ['mr', 'plate', 'ತಟ್ಟೆ'],
    ['hi', 'cup', 'कप cup'], // mixed scripts
  ];
  it('flags every one of them after the whole check chain, even if Nova calls it fine', async () => {
    let flagged = 0;
    for (const [lang, label, word] of WRONG) {
      const checked = await glossCheck(
        [card(label, word)],
        lang,
        async (w) => w.map(() => label), // the gloss says it means the label
        async (objects) => objects.map(() => word), // and the re-prompt even agrees
      );
      if (checkScript(checked, lang)[0].doubtful) flagged++;
    }
    expect(flagged).toBe(WRONG.length);
  });

  it('never lets the loanword list excuse a Romanized word, and leaves right-script words alone', () => {
    expect(checkScript([card('cup', 'ಕಪ್')], 'kn')[0].doubtful).toBe(false);
    expect(checkScript([card('chair', 'चेयर')], 'hi')[0].doubtful).toBe(false);
    expect(checkScript([card('cup', 'cup')], 'kn')[0].doubtful).toBe(true);
  });
});

describe('ai_quota cap', () => {
  /** Same contract as the adjust_quota RPC: +1 only below the cap, -1 gives one back. */
  const counter = (start: number, max = 30) => {
    let n = start;
    return {
      adjust: async (by: 1 | -1) => {
        if (by === 1) return n < max ? (n++, true) : false;
        n--;
        return true;
      },
      get used() {
        return n;
      },
    };
  };

  it('never runs a call past the daily cap', async () => {
    const q = counter(29);
    let ran = 0;
    expect(await withQuota(q.adjust, async () => (ran++, 'ok'))).toBe('ok');
    expect(await withQuota(q.adjust, async () => (ran++, 'ok'))).toBeUndefined();
    expect(ran).toBe(1);
    expect(q.used).toBe(30);
  });

  it('gives the scan back when the call fails', async () => {
    const q = counter(10);
    const out = await withQuota(q.adjust, async () => {
      throw new Error('Bedrock is down');
    });
    expect(out).toBeUndefined();
    expect(q.used).toBe(10);
  });

  it('a scene whose re-prompt is over the cap keeps its doubts and never goes past 30', async () => {
    const q = counter(29); // the gloss takes the 30th scan; the re-prompt has none left
    let nounCalls = 0;
    const out = await glossCheck(
      [card('cup', 'ಕಪ್ಪು')],
      'kn',
      (words) => withQuota(q.adjust, async () => words.map(() => 'black')),
      (objects) => withQuota(q.adjust, async () => (nounCalls++, objects.map(() => 'ಕಪ್'))),
    );
    expect(out[0].doubtful).toBe(true);
    expect(nounCalls).toBe(0);
    expect(q.used).toBe(30);
  });

  it('a scene with room takes exactly two scans for the gloss and the re-prompt', async () => {
    const q = counter(0);
    await glossCheck(
      [card('cup', 'ಕಪ್ಪು'), card('chair', 'ಚೇರ್')],
      'kn',
      (words) => withQuota(q.adjust, async () => words.map(() => 'black')),
      (objects) => withQuota(q.adjust, async () => objects.map(() => 'ಕಪ್')),
    );
    expect(q.used).toBe(2);
    // With nothing doubted and every word a loanword there is no call and no scan.
    const none = counter(0);
    await glossCheck(
      [card('chair', 'ಚೇರ್')],
      'kn',
      (words) => withQuota(none.adjust, async () => words),
      (objects) => withQuota(none.adjust, async () => objects.map(() => '')),
    );
    expect(none.used).toBe(0);
  });
});
