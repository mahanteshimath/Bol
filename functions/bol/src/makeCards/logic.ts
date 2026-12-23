import { z } from 'zod';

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

/**
 * Third check, after the self-check: reads each home word back into English (`translate`, one
 * text-only Nova call) and flags the card when the gloss isn't its English label, so a real word
 * with the wrong meaning (ಕಪ್ಪು "black" on a cup) is caught. An empty home word is flagged without
 * asking. English boards are skipped. If `translate` couldn't run, cards are left as they were.
 */
export async function backTranslateCheck(
  cards: readonly Suggestion[],
  language: string,
  translate: (words: string[], language: string) => Promise<string[] | undefined>,
): Promise<Suggestion[]> {
  if (language === 'en') return [...cards];
  const asked = cards.filter((s) => s.labelLocal.trim());
  const glosses = asked.length
    ? await translate(
        asked.map((s) => s.labelLocal),
        language,
      )
    : [];
  return cards.map((s) => {
    const i = asked.indexOf(s);
    const wrong = i < 0 || (!!glosses && !sameThing(glosses[i] ?? '', s.label));
    return wrong ? { ...s, doubtful: true } : s;
  });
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
