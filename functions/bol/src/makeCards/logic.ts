import { z } from 'zod';
import { isLoanword, normalizeWord } from './loanwords';

/** Bounding box in 0–1 image coordinates (Rekognition's shape, lowercase keys). */
export type Box = { left: number; top: number; width: number; height: number };
/** `seen`: Rekognition's best confidence (0–1) for this box; 0 when there was no detection. */
export type Candidate = { box: Box; hints: string[]; score: number; seen?: number };

type RekLabel = {
  Name?: string;
  Confidence?: number;
  Parents?: { Name?: string }[];
  Instances?: {
    Confidence?: number;
    BoundingBox?: { Left?: number; Top?: number; Width?: number; Height?: number };
  }[];
};

export const MAX_CARDS = 8;
const MIN_AREA = 0.01; // Smaller than 1% of the photo is too small to be a recognisable card.
const MAX_AREA = 0.6; // Bigger than 60% is the backdrop (a table or wall), not a thing to point at.
const MERGE_IOU = 0.6;

// People and body parts are never labelled (privacy); room words are scenery, not cards.
const SKIP = new Set([
  ...['person', 'people', 'human', 'face', 'head', 'body part', 'hand', 'finger', 'arm', 'leg'],
  ...['foot', 'skin', 'neck', 'torso', 'ear', 'eye', 'mouth', 'nose', 'hair', 'man', 'woman'],
  ...['boy', 'girl', 'child', 'baby', 'kid', 'adult', 'male', 'female', 'crowd', 'selfie'],
  ...['portrait', 'indoors', 'room', 'housing', 'building', 'architecture', 'floor', 'flooring'],
  ...['wall', 'interior design', 'home decor', 'kitchen', 'living room', 'bedroom'],
]);

export function iou(a: Box, b: Box) {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / (a.width * a.height + b.width * b.height - inter);
}

/**
 * Rekognition labels → the boxes worth turning into cards: skips people, body parts and scenery,
 * keeps boxes between 1% and 60% of the photo, merges boxes that overlap by IoU > 0.6 (a "Cup" and
 * a "Mug" on the same object), and keeps the 8 best by confidence × area.
 */
export function pickCandidates(labels: readonly RekLabel[]): Candidate[] {
  const all: Candidate[] = [];
  for (const label of labels) {
    const name = label.Name ?? '';
    const names = [name, ...(label.Parents ?? []).map((p) => p.Name ?? '')];
    if (names.some((n) => SKIP.has(n.toLowerCase()))) continue;
    for (const inst of label.Instances ?? []) {
      const b = inst.BoundingBox;
      if (!b) continue;
      const box = {
        left: b.Left ?? 0,
        top: b.Top ?? 0,
        width: b.Width ?? 0,
        height: b.Height ?? 0,
      };
      const area = box.width * box.height;
      if (area < MIN_AREA || area > MAX_AREA) continue;
      const confidence = (inst.Confidence ?? label.Confidence ?? 0) / 100;
      all.push({ box, hints: [name], score: confidence * area, seen: confidence });
    }
  }
  const kept: Candidate[] = [];
  for (const c of all.sort((a, b) => b.score - a.score)) {
    const twin = kept.find((k) => iou(k.box, c.box) > MERGE_IOU);
    if (twin) {
      twin.hints.push(...c.hints.filter((h) => !twin.hints.includes(h)));
      twin.seen = Math.max(twin.seen ?? 0, c.seen ?? 0);
    } else kept.push(c);
  }
  return kept.slice(0, MAX_CARDS);
}

export const WHOLE_IMAGE: Box = { left: 0, top: 0, width: 1, height: 1 };

const CATEGORIES = ['people', 'actions', 'things', 'describing', 'social', 'places'] as const;
const NamedCard = z.object({
  index: z.number().int().min(1),
  label: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .transform((s) => s.toLowerCase()),
  labelLocal: z.string().trim().max(30).catch(''),
  category: z.enum(CATEGORIES).catch('things'),
  confidence: z.number().min(0).max(1).catch(0.5),
  skip: z.boolean().catch(false),
});
const Reply = z.object({ cards: z.array(NamedCard) });
export type NamedCard = z.infer<typeof NamedCard>;

/** Nova usually returns {"cards": [...]}, but sometimes a bare array, a code fence or a sentence around it. */
export function parseReply(text: string): NamedCard[] {
  const start = text.search(/[[{]/);
  const end = start < 0 ? -1 : text.lastIndexOf(text[start] === '[' ? ']' : '}');
  if (end < start || start < 0) throw new Error('No JSON in the model reply');
  const json: unknown = JSON.parse(text.slice(start, end + 1));
  return Reply.parse(Array.isArray(json) ? { cards: json } : json).cards;
}

export type Suggestion = {
  box: Box;
  label: string;
  labelLocal: string;
  category: (typeof CATEGORIES)[number];
  confidence: number;
  /** The self-check doubts this word: the parent sees "check this word". */
  doubtful?: boolean;
};

/** Joins named cards back to their boxes; drops skipped people and repeated words. */
export function toSuggestions(
  candidates: readonly Candidate[],
  named: readonly NamedCard[],
): Suggestion[] {
  const best = new Map<string, Suggestion>();
  for (const n of named) {
    const c = candidates[n.index - 1];
    if (!c || n.skip) continue;
    const s = {
      box: c.box,
      label: n.label,
      labelLocal: n.labelLocal,
      category: n.category,
      confidence: n.confidence,
    };
    if ((best.get(n.label)?.confidence ?? -1) < s.confidence) best.set(n.label, s);
  }
  return [...best.values()];
}

const SEEN_OK = 0.8;
const NAMED_OK = 0.6;
const stem = (w: string) => w.toLowerCase().trim().replace(/e?s$/, '');

/** Nova's word matches one of Rekognition's labels for the box ("cups" ~ "Cup", "cup" ~ "Coffee Cup"). */
export function agrees(label: string, hints: readonly string[]) {
  const words = new Set(label.split(/\s+/).map(stem));
  return hints.some((h) => h.split(/\s+/).some((w) => words.has(stem(w))));
}

// Words that name the same card. Kept small on purpose: a wider list starts matching wrong words.
const SYNONYMS = [
  ['cup', 'tumbler', 'glass', 'mug'],
  ['chappal', 'sandal', 'slipper'],
  ['sofa', 'couch', 'settee'],
  ['pitcher', 'jug'],
  ['roti', 'chapati', 'flatbread'],
  ['pan', 'tawa', 'griddle'],
];
const CANON = new Map(SYNONYMS.flatMap((g) => g.map((w) => [stem(w), g[0]] as const)));
const FILLER = new Set(['a', 'an', 'the', 'of', 'to', 'some']);
const canon = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((w) => w && !FILLER.has(w))
    .map((w) => CANON.get(stem(w)) ?? w)
    .join(' ');

/** An English gloss of the home word means the card's English label ("tumbler" ~ "cup", "hand bag" ~ "handbag", "black" ≁ "cup"). */
export const sameThing = (gloss: string, label: string) =>
  agrees(canon(gloss), [canon(label)]) ||
  canon(gloss).replace(/ /g, '') === canon(label).replace(/ /g, '');

/** `{"glosses":["glass","black"]}` → ['glass', 'black']; undefined when the reply doesn't fit `count`. */
export function parseGlosses(text: string, count: number): string[] | undefined {
  try {
    const start = text.indexOf('{');
    const json = JSON.parse(text.slice(start, text.lastIndexOf('}') + 1)) as { glosses?: unknown };
    const g = json.glosses;
    return Array.isArray(g) && g.length === count && g.every((x) => typeof x === 'string')
      ? (g as string[])
      : undefined;
  } catch {
    return undefined;
  }
}

/** `{"words":["ಕಪ್","ಚಾಕು"]}` → ['ಕಪ್','ಚಾಕು']; undefined when it doesn't fit `count`. */
export function parseWordList(text: string, count: number): string[] | undefined {
  try {
    const start = text.indexOf('{');
    const json = JSON.parse(text.slice(start, text.lastIndexOf('}') + 1)) as { words?: unknown };
    const w = json.words;
    return Array.isArray(w) && w.length === count && w.every((x) => typeof x === 'string')
      ? (w as string[]).map((x) => x.trim())
      : undefined;
  } catch {
    return undefined;
  }
}
/**
 * The same word typed two ways: equal once joiners and the nukta are ignored, with or without
 * spaces; or the same whole words with one side shorter (टिफिन for टिफिन बॉक्स).
 */
export const sameSpelling = (a: string, b: string) => {
  const [x, y] = [normalizeWord(a), normalizeWord(b)];
  if (!x || !y) return false;
  if (x === y || x.replace(/ /g, '') === y.replace(/ /g, '')) return true;
  const [tx, ty] = [x.split(' '), y.split(' ')];
  const [short, long] = tx.length <= ty.length ? [tx, ty] : [ty, tx];
  return short.length < long.length && short.every((w) => long.includes(w));
};
// A literal meaning that is a colour or an action, not a thing (ಕಪ್ಪು "black", "to cut"): the
// re-prompt may not clear these, because a model that half-knows the word can echo it back.
const NOT_A_THING =
  /^to\b|\b(?:black|white|red|blue|green|yellow|brown|gr[ae]y|pink|purple|colou?rs?|dark)\b/i;
/** One text-only Nova call: English object labels → the one everyday home word for each (see NOUN). */
export type Suggest = (objects: string[], language: string) => Promise<string[] | undefined>;
/**
 * Third check, after the self-check, in three steps:
 *  1. A home word on the everyday-loanword list for the card's label (ಚೇರ್ for chair) is valid and
 *     is not sent to Nova: a dictionary-style gloss of these says "unknown" or a lookalike.
 *  2. The other words are read back into English (`translate`, one text-only call). A gloss that
 *     isn't the card's English label doubts the card (ಕಪ್ಪು "black" on a cup).
 *  3. Doubted cards get one constrained re-prompt (`suggest`): the one everyday home noun for the
 *     physical object, with the doubted word left out of the question. If the card's word is that
 *     word it was a valid spoken word and the doubt is dropped; otherwise the badge stays. A doubt
 *     whose literal meaning is a colour or a verb is never dropped.
 * An empty home word is flagged without asking. English boards are skipped. If `translate` couldn't
 * run, cards are left as they were; if `suggest` couldn't run, the doubts stand.
 */
export async function backTranslateCheck(
  cards: readonly Suggestion[],
  language: string,
  translate: (words: string[], language: string) => Promise<string[] | undefined>,
  suggest?: Suggest,
): Promise<Suggestion[]> {
  if (language === 'en') return [...cards];
  const known = (s: Suggestion) => isLoanword(s.labelLocal, s.label, language);
  const asked = cards.filter((s) => s.labelLocal.trim() && !known(s));
  const glosses = asked.length
    ? await translate(
        asked.map((s) => s.labelLocal),
        language,
      )
    : [];
  const doubted = glosses ? asked.filter((s, i) => !sameThing(glosses[i] ?? '', s.label)) : [];
  const everyday =
    doubted.length && suggest
      ? await suggest(
          doubted.map((s) => s.label),
          language,
        )
      : undefined;
  const cleared = new Set(
    doubted.filter(
      (s, j) =>
        !NOT_A_THING.test(glosses?.[asked.indexOf(s)] ?? '') &&
        sameSpelling(everyday?.[j] ?? '', s.labelLocal),
    ),
  );
  return cards.map((s) => {
    const wrong = !s.labelLocal.trim() || (doubted.includes(s) && !cleared.has(s));
    return wrong ? { ...s, doubtful: true } : s;
  });
}
/**
 * Runs `run` against the parent's daily `ai_quota`: takes one scan first (`adjust(1)`; false means
 * the cap is reached, and `run` never starts) and gives it back if `run` fails. Every extra Nova
 * call goes through this, so none of them can push a parent past the cap. Resolves undefined when
 * it could not run.
 */
export async function withQuota<T>(
  adjust: (by: 1 | -1) => Promise<boolean>,
  run: () => Promise<T>,
  name = 'check',
): Promise<T | undefined> {
  if (!(await adjust(1))) return undefined;
  try {
    return await run();
  } catch (e) {
    console.warn(`${name} failed`, e);
    await adjust(-1).catch(() => undefined);
    return undefined;
  }
}

/** First check, free: Rekognition saw the same thing with high confidence and Nova was sure of its word. */
export const trusted = (s: Suggestion, c: Candidate | undefined) =>
  !!c && (c.seen ?? 0) >= SEEN_OK && s.confidence >= NAMED_OK && agrees(s.label, c.hints);

/** "1 yes\n2 no" → [true, false]; a missing or unclear line counts as no. */
export function parseVerdicts(text: string, count: number): boolean[] {
  const yes = new Set<number>();
  for (const m of text.matchAll(/(\d+)\W{0,3}(yes|no)\b/gi))
    if (m[2].toLowerCase() === 'yes') yes.add(Number(m[1]));
  return Array.from({ length: count }, (_, i) => yes.has(i + 1));
}

const SCRIPTS: Record<string, RegExp> = {
  en: /\p{Script=Latin}/u,
  kn: /\p{Script=Kannada}/u,
  hi: /\p{Script=Devanagari}/u,
  mr: /\p{Script=Devanagari}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
};
const LETTER = /\p{L}/gu;

/** True when `word` has at least one letter and every letter belongs to `language`'s script. */
export function inScript(word: string, language: string) {
  const script = SCRIPTS[language];
  if (!script) return true;
  const letters = word.match(LETTER);
  return !!letters && letters.every((ch) => script.test(ch));
}

/**
 * Free script check after the self-check: a card whose home-language word is not in the board
 * language's script is flagged (e.g. Hindi in Latin letters, Punjabi script on an English/Hindi
 * board, or mixed scripts). English boards still normalise `labelLocal` to the English `label`.
 */
export const checkScript = (cards: readonly Suggestion[], language: string): Suggestion[] =>
  cards.map((s) => {
    const wrong = !inScript(s.labelLocal || (language === 'en' ? s.label : ''), language);
    const out = language === 'en' ? { ...s, labelLocal: s.label } : s;
    return wrong ? { ...out, doubtful: true } : out;
  });

/**
 * Second check: cards the free check can't trust go to `verify` (one short Nova yes/no call over
 * their crops). `verify` returns undefined when it couldn't run (quota spent, call failed): those
 * cards are flagged too, so the parent is asked rather than a wrong word slipping through.
 */
export async function selfCheck(
  cards: readonly Suggestion[],
  candidates: readonly Candidate[],
  verify: (indexes: number[], labels: string[]) => Promise<boolean[] | undefined>,
): Promise<Suggestion[]> {
  const indexOf = (s: Suggestion) => candidates.findIndex((c) => c.box === s.box);
  const unsure = cards.filter((s) => !trusted(s, candidates[indexOf(s)]));
  const verdicts = unsure.length
    ? await verify(
        unsure.map(indexOf),
        unsure.map((s) => s.label),
      )
    : [];
  return cards.map((s) => {
    const i = unsure.indexOf(s);
    return { ...s, doubtful: i >= 0 && verdicts?.[i] !== true };
  });
}
