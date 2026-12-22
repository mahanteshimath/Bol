import { z } from 'zod';

/** Bounding box in 0–1 image coordinates (Rekognition's shape, lowercase keys). */
export type Box = { left: number; top: number; width: number; height: number };
export type Candidate = { box: Box; hints: string[]; score: number };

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
      all.push({ box, hints: [name], score: confidence * area });
    }
  }
  const kept: Candidate[] = [];
  for (const c of all.sort((a, b) => b.score - a.score)) {
    const twin = kept.find((k) => iou(k.box, c.box) > MERGE_IOU);
    if (twin) twin.hints.push(...c.hints.filter((h) => !twin.hints.includes(h)));
    else kept.push(c);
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
