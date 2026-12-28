import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import { cropJpeg, decodeJpeg } from './crop';
import {
  agrees,
  backTranslateCheck,
  checkScript,
  iou,
  MAX_CARDS,
  mergeCandidates,
  parseGlosses,
  parseObjects,
  parseReply,
  parseVerdicts,
  pickCandidates,
  sameThing,
  selfCheck,
  toSuggestions,
  type Box,
  type Candidate,
  type Suggestion,
} from './logic';
import { CHECK, DETECT, GLOSS, NOUN, render, SYSTEM, USER } from './prompt';

/** The gloss and re-prompt path on its own (the household lexicon off), as in Step 15. */
const glossCheck = (
  cards: Parameters<typeof backTranslateCheck>[0],
  language: string,
  translate: Parameters<typeof backTranslateCheck>[2],
  suggest?: Parameters<typeof backTranslateCheck>[3],
) => backTranslateCheck(cards, language, translate, suggest, { lexicon: false });

const fixture = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const labels = (name: string) => JSON.parse(fixture(name)).Labels;

describe('pickCandidates', () => {
  it('keeps the real kitchen-table objects, best first, and ignores labels without a box', () => {
    // Real Rekognition output for a CC0 kitchen-table photo; "Mason Jar" and "Food" have no boxes.
    const c = pickCandidates(labels('rekognition-kitchen.json'));
    expect(c.map((x) => x.hints[0])).toEqual(['Plate', 'Bread', 'Cup', 'Spoon']);
  });

  it('drops people, body parts, scenery, tiny and backdrop-sized boxes and merges duplicates', () => {
    const c = pickCandidates(labels('rekognition-synthetic.json'));
    expect(c.map((x) => x.hints)).toEqual([['Cup', 'Mug'], ['Spoon']]);
  });

  it('keeps at most MAX_CARDS', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      Name: `Thing${i}`,
      Confidence: 90,
      Instances: [
        {
          Confidence: 90,
          BoundingBox: {
            Left: (i % 4) * 0.25,
            Top: Math.floor(i / 4) * 0.3,
            Width: 0.2,
            Height: 0.2,
          },
        },
      ],
    }));
    expect(pickCandidates(many)).toHaveLength(MAX_CARDS);
  });
});

describe('parseObjects', () => {
  it('reads named boxes on a 0–1000 scale', () => {
    expect(parseObjects('{"objects":[{"name":"Spoon","box":[250,500,500,750]}]}')).toEqual([
      { name: 'spoon', box: { left: 0.25, top: 0.5, width: 0.25, height: 0.25 } },
    ]);
  });
  it('reads "bbox" or "label" too: one reply can mix the keys', () => {
    const reply = `{"objects":[{"name":"skillet","box":[0,0,250,250]},
      {"name":"bowl","bbox":[250,0,500,250]},{"label":"garlic","bounding_box":[500,0,750,250]}]}`;
    expect(parseObjects(reply).map((o) => o.name)).toEqual(['skillet', 'bowl', 'garlic']);
  });
  it('keeps the good objects from a fenced, cut-off or badly closed reply', () => {
    const reply =
      '```json\n{"objects":[{"name":"cup","box":[0,0,500,500]}]], {"name":"jar","box":[1,2]}, {"name":"pan","box":[500,500,900,900]}, {"name":"kn';
    expect(parseObjects(reply).map((o) => o.name)).toEqual(['cup', 'pan']);
  });
  it('returns nothing for a reply without objects', () => {
    expect(parseObjects('I cannot help with that.')).toEqual([]);
  });
});
describe('mergeCandidates', () => {
  const box = (left: number, top: number, size = 0.2): Box => ({
    left,
    top,
    width: size,
    height: size,
  });
  const rek = (name: string, b: Box): Candidate => ({ box: b, hints: [name], score: 1, seen: 0.9 });
  it('puts objects both found first, then vision-only, then Rekognition-only', () => {
    const merged = mergeCandidates(
      [rek('Plant', box(0.7, 0.7)), rek('Coffee Cup', box(0, 0))],
      [
        { name: 'frying pan', box: box(0.4, 0) },
        { name: 'pitcher', box: box(0.01, 0.01) },
      ],
    );
    expect(merged.map((c) => c.hints)).toEqual([
      ['pitcher', 'Coffee Cup'],
      ['frying pan'],
      ['Plant'],
    ]);
  });
  it('drops people, group words, specks and backdrops, and keeps one card per name', () => {
    const merged = mergeCandidates(
      [],
      [
        { name: 'person', box: box(0, 0) },
        { name: 'food', box: box(0.3, 0) },
        { name: 'crumb', box: box(0.6, 0, 0.02) },
        { name: 'wall hanging', box: box(0, 0, 0.9) },
        { name: 'bowl', box: box(0, 0.5) },
        { name: 'bowls', box: box(0.3, 0.5) },
        { name: 'spoon', box: box(0.6, 0.5, 0.08) },
      ],
    );
    expect(merged.map((c) => c.hints[0])).toEqual(['bowl', 'spoon']);
  });
  it('keeps at most MAX_CARDS and falls back to Rekognition when the vision model found nothing', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      name: `thing ${String.fromCharCode(97 + i)}`,
      box: box((i % 4) * 0.25, Math.floor(i / 4) * 0.3),
    }));
    expect(mergeCandidates([], many)).toHaveLength(MAX_CARDS);
    expect(mergeCandidates([rek('Cup', box(0, 0))], []).map((c) => c.hints)).toEqual([['Cup']]);
  });
  it('trusts a vision-model find that Nova names the same way, without a second call', async () => {
    const [candidate] = mergeCandidates([], [{ name: 'spoon', box: box(0, 0) }]);
    const verify = async () => [false];
    const [card] = await selfCheck(
      [{ box: candidate.box, label: 'spoon', labelLocal: '', category: 'things', confidence: 0.9 }],
      [candidate],
      verify,
    );
    expect(card.doubtful).toBe(false);
  });
});
describe('iou', () => {
  const a: Box = { left: 0, top: 0, width: 0.5, height: 0.5 };
  it('is 1 for the same box, 0 when apart and 1/3 for half overlap', () => {
    expect(iou(a, a)).toBe(1);
    expect(iou(a, { left: 0.6, top: 0.6, width: 0.2, height: 0.2 })).toBe(0);
    expect(iou(a, { ...a, left: 0.25 })).toBeCloseTo(1 / 3);
  });
});

describe('parseReply and toSuggestions', () => {
  it('maps named cards back to their boxes', () => {
    const c = pickCandidates(labels('rekognition-kitchen.json'));
    const s = toSuggestions(c, parseReply(fixture('nova-ok.json')));
    expect(s.map((x) => x.label)).toEqual(['plate', 'bread', 'cup', 'spoon']);
    expect(s[0].box).toEqual(c[0].box);
    expect(s[3].labelLocal).toBe('ಚಮಚ');
  });

  it('copes with a code fence, bad category/confidence, skipped people and repeated words', () => {
    const named = parseReply(fixture('nova-fenced-messy.txt'));
    expect(named[0]).toMatchObject({ label: 'cup', category: 'things', confidence: 0.5 });
    const box = { left: 0, top: 0, width: 0.2, height: 0.2 };
    const c = [1, 2, 3].map(() => ({ box, hints: [], score: 1 }));
    const s = toSuggestions(c, named);
    expect(s).toHaveLength(1); // "boy" skipped, second "cup" is a repeat
    expect(s[0].labelLocal).toBe('ಲೋಟ');
  });

  it('accepts the bare array Nova really returned for the kitchen photo, dropping the skipped crop', () => {
    const c = pickCandidates(labels('rekognition-kitchen.json'));
    const s = toSuggestions(c, parseReply(fixture('nova-bare-array.txt')));
    expect(s.map((x) => x.label)).toEqual(['bread', 'cup', 'spoon']); // index 1 (the plate) was skipped
    expect(s[0].box).toEqual(c[1].box);
  });

  it('throws so the caller can retry when the reply is not valid', () => {
    expect(() => parseReply(fixture('nova-not-json.txt'))).toThrow();
    expect(() => parseReply('{"cards":[{"index":0,"label":"cup"}]}')).toThrow();
    expect(() => parseReply('{"cards":[{"index":1,"label":""}]}')).toThrow();
  });
});

describe('prompt', () => {
  it('matches docs/ai-prompts/card-naming.md exactly', () => {
    const doc = readFileSync(
      new URL('../../../../docs/ai-prompts/card-naming.md', import.meta.url),
      'utf8',
    ).replace(/\r\n/g, '\n');
    const block = (heading: string) =>
      doc.split(`## ${heading}`)[1].match(/```text\n([\s\S]*?)\n```/)![1];
    expect(block('System')).toBe(SYSTEM);
    expect(block('User')).toBe(USER);
    expect(block('Detect')).toBe(DETECT);
    expect(block('Check')).toBe(CHECK);
    expect(block('Gloss')).toBe(GLOSS);
    expect(block('Everyday noun')).toBe(NOUN);
  });

  it('fills the language and hints', () => {
    const text = render(USER, { language: 'kn', languageName: 'Kannada', hints_json: '[["Cup"]]' });
    expect(text).toContain('Language: kn (Kannada).');
    expect(text).toContain('hints (may be wrong): [["Cup"]].');
    expect(text).not.toContain('{{');
  });
});

describe('self-check', () => {
  const box = (n: number): Box => ({ left: n / 10, top: 0, width: 0.1, height: 0.1 });
  const cand = (n: number, hints: string[], seen: number): Candidate => ({
    box: box(n),
    hints,
    score: 1,
    seen,
  });
  const card = (c: Candidate, label: string, confidence = 0.9): Suggestion => ({
    box: c.box,
    label,
    labelLocal: '',
    category: 'things',
    confidence,
  });

  it('matches plurals and multi-word labels, not unrelated words', () => {
    expect(agrees('cups', ['Cup'])).toBe(true);
    expect(agrees('cup', ['Coffee Cup'])).toBe(true);
    expect(agrees('tumbler', ['Cup', 'Glass'])).toBe(false);
  });

  it('reads yes/no lines, treating missing or unclear ones as no', () => {
    expect(parseVerdicts('1 yes\n2. No\n3: YES', 4)).toEqual([true, false, true, false]);
    expect(parseVerdicts('I think so', 1)).toEqual([false]);
  });

  it('asks Nova only about untrusted cards and flags the ones it says no to', async () => {
    const c = [
      cand(0, ['Cup'], 0.95), // trusted: Rekognition agrees, confident
      cand(1, ['Cup', 'Glass'], 0.95), // "tumbler" disagrees → asked, yes
      cand(2, ['Bowl'], 0.6), // low Rekognition confidence → asked, no
    ];
    const cards = [card(c[0], 'cup'), card(c[1], 'tumbler'), card(c[2], 'bowl')];
    const asked: [number[], string[]][] = [];
    const out = await selfCheck(cards, c, async (idx, labels) => {
      asked.push([idx, labels]);
      return [true, false];
    });
    expect(asked).toEqual([
      [
        [1, 2],
        ['tumbler', 'bowl'],
      ],
    ]);
    expect(out.map((x) => x.doubtful)).toEqual([false, false, true]);
    expect(cards[0].doubtful).toBeUndefined(); // the input is not mutated
  });

  it('makes no extra call when every card is trusted', async () => {
    const c = [cand(0, ['Spoon'], 0.9)];
    let calls = 0;
    const out = await selfCheck([card(c[0], 'spoon')], c, async () => (calls++, []));
    expect(calls).toBe(0);
    expect(out[0].doubtful).toBe(false);
  });

  it('flags every unchecked card when the check cannot run (quota spent or call failed)', async () => {
    const c = [cand(0, [], 0), cand(1, ['Ball'], 0.99)];
    const out = await selfCheck(
      [card(c[0], 'roti'), card(c[1], 'ball', 0.3)],
      c,
      async () => undefined,
    );
    expect(out.map((x) => x.doubtful)).toEqual([true, true]);
  });

  it('flags home words not in the board language script, including Latin-in-Hindi and Punjabi-in-English', () => {
    const c = cand(0, [], 0);
    const word = (label: string, labelLocal: string) => ({
      ...card(c, label),
      labelLocal,
      doubtful: false,
    });
    // Photo 8: Hindi board with Latin letters ("aggarbati")
    expect(checkScript([word('incense stick', 'aggarbati')], 'hi')[0].doubtful).toBe(true);
    // Photo 15: English board with Punjabi/Gurmukhi script ("ਲੱਡੂ")
    expect(checkScript([word('laddu', 'ਲੱਡੂ')], 'en')[0]).toMatchObject({
      labelLocal: 'laddu',
      doubtful: true,
    });
    // Punjabi script on a Hindi board, and mixed Latin + Devanagari
    expect(checkScript([word('laddu', 'ਲੱਡੂ')], 'hi')[0].doubtful).toBe(true);
    expect(checkScript([word('steel pot', 'steel पॉट')], 'hi')[0].doubtful).toBe(true);
    // Valid scripts stay unflagged
    expect(checkScript([word('pillow', 'pillow')], 'en')[0]).toMatchObject({
      labelLocal: 'pillow',
      doubtful: false,
    });
    expect(checkScript([word('laddu', 'ಲಡ್ಡು')], 'kn')[0].doubtful).toBe(false);
    expect(checkScript([word('laddu', 'लाडू')], 'mr')[0].doubtful).toBe(false);
    expect(checkScript([word('laddu', 'லட்டு')], 'kn')[0].doubtful).toBe(true);
  });
});

describe('backTranslateCheck', () => {
  const box: Box = { left: 0, top: 0, width: 0.1, height: 0.1 };
  const card = (label: string, labelLocal: string): Suggestion => ({
    box,
    label,
    labelLocal,
    category: 'things',
    confidence: 0.9,
    doubtful: false,
  });
  // The literal meanings a dictionary gives for the words on the cards.
  const MEANING: Record<string, string> = {
    ಕಪ್ಪು: 'black',
    ಮಚ್ಚೆ: 'mole',
    ಕತ್ತರಿಸು: 'to cut',
    ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್: 'blackboard',
    'ಕೆಂಪು ಹಣ್ಣು': 'red fruit',
    ಬಾನಾನ: 'unknown',
    'ಹಾಟ್ ಚಾಕೋಲೇಟ್': 'hot chocolate',
    ಲೋಟ: 'glass',
    ಬಾಳೆಹಣ್ಣು: 'banana',
    चम्मच: 'spoon',
    'ಕಾಫಿ ಕಪ್': 'coffee cup',
  };
  const translate = async (words: string[]) => words.map((w) => MEANING[w]);

  it('flags the 8 Kannada cards with the right English label but the wrong meaning', async () => {
    const wrong = [
      card('cup', 'ಕಪ್ಪು'),
      card('knife', 'ಮಚ್ಚೆ'),
      card('scissors', 'ಕತ್ತರಿಸು'),
      card('sofa', 'ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್'),
      card('orange', 'ಕೆಂಪು ಹಣ್ಣು'),
      card('banana', 'ಬಾನಾನ'),
      card('coffee', 'ಹಾಟ್ ಚಾಕೋಲೇಟ್'),
      card('chappal', ''),
    ];
    const asked: string[][] = [];
    const out = await glossCheck(wrong, 'kn', async (w) => (asked.push(w), translate(w)));
    expect(out.map((x) => x.doubtful)).toEqual(wrong.map(() => true));
    expect(asked).toHaveLength(1); // one call for the whole scene, the empty word not sent
    expect(asked[0]).toHaveLength(7);
  });

  it('passes correct pairs, including synonyms, and leaves earlier flags alone', async () => {
    const right = [
      card('cup', 'ಲೋಟ'),
      card('banana', 'ಬಾಳೆಹಣ್ಣು'),
      card('cup', 'ಕಾಫಿ ಕಪ್'),
      { ...card('cup', 'ಲೋಟ'), doubtful: true },
    ];
    const out = await glossCheck(right, 'kn', translate);
    expect(out.map((x) => x.doubtful)).toEqual([false, false, false, true]);
    const hi = await glossCheck([card('spoon', 'चम्मच')], 'hi', translate);
    expect(hi[0].doubtful).toBe(false);
  });

  it('matches synonyms but not unrelated words', () => {
    expect(sameThing('tumbler', 'cup')).toBe(true);
    expect(sameThing('slippers', 'chappal')).toBe(true);
    expect(sameThing('couch', 'sofa')).toBe(true);
    expect(sameThing('hand bag', 'handbag')).toBe(true); // Nova's real gloss of ಹ್ಯಾಂಡ್‌ಬ್ಯಾಗ್
    expect(sameThing('black', 'cup')).toBe(false);
    expect(sameThing('to cut', 'scissors')).toBe(false);
    expect(sameThing('unknown', 'banana')).toBe(false);
  });

  it('leaves cards as they were when translate cannot run, and skips English boards', async () => {
    const cards = [card('cup', 'ಕಪ್ಪು')];
    expect(await glossCheck(cards, 'kn', async () => undefined)).toEqual(cards);
    let calls = 0;
    await glossCheck([card('cup', 'cup')], 'en', async () => (calls++, []));
    expect(calls).toBe(0);
  });

  it('reads the gloss JSON only when it has one string per word', () => {
    expect(parseGlosses('```json\n{"glosses":["glass","black"]}\n```', 2)).toEqual([
      'glass',
      'black',
    ]);
    expect(parseGlosses('{"glosses":["glass"]}', 2)).toBeUndefined();
    expect(parseGlosses('no idea', 1)).toBeUndefined();
  });
});

describe('cropJpeg', () => {
  it('returns a valid JPEG of the padded box, shrunk to maxSide', () => {
    const w = 200;
    const h = 100;
    const data = new Uint8Array(w * h * 4).fill(255);
    const photo = jpeg.encode({ data, width: w, height: h }, 90).data;
    const out = cropJpeg(decodeJpeg(photo), { left: 0.5, top: 0.2, width: 0.2, height: 0.6 }, 32);
    expect([out[0], out[1]]).toEqual([0xff, 0xd8]);
    const crop = decodeJpeg(out);
    expect(Math.max(crop.width, crop.height)).toBe(32);
    expect(crop.height).toBeGreaterThan(crop.width); // tall box stays tall
  });
});
