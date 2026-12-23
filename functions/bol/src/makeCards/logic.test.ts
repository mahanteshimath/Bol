import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import { cropJpeg, decodeJpeg } from './crop';
import {
  agrees,
  checkScript,
  iou,
  MAX_CARDS,
  parseReply,
  parseVerdicts,
  pickCandidates,
  selfCheck,
  toSuggestions,
  type Box,
  type Candidate,
  type Suggestion,
} from './logic';
import { CHECK, render, SYSTEM, USER } from './prompt';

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

  it('keeps at most 8', () => {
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
    expect(block('Check')).toBe(CHECK);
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
