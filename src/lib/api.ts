import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../amplify/data/resource';
import { seedCoreCards, type Category, type Language } from './grid';
import type { Day } from './stats';
import { parseTaps, type UsageTotals } from './usage';

const client = generateClient<Schema>();

export type Child = Schema['Child']['type'];
export type Board = Schema['Board']['type'];
export type Card = Schema['Card']['type'];
export type Report = Schema['Report']['type'];

export const FRIENDLY_ERROR =
  "We couldn't reach Bol just now. Please check your connection and try again.";

/** Unwraps Amplify's { data, errors } and turns any failure into one friendly message. */
async function call<T>(p: Promise<{ data: T; errors?: unknown[] }>): Promise<NonNullable<T>> {
  const res = await p.catch((e: unknown) => ({ data: null, errors: [e] }));
  if (res.errors?.length || res.data == null) {
    console.error('Bol API error', res.errors);
    throw new Error(FRIENDLY_ERROR);
  }
  return res.data as NonNullable<T>;
}

export const listChildren = () => call(client.models.Child.list());
export const getChild = (id: string) => call(client.models.Child.get({ id }));
export const updateChild = (input: Schema['Child']['updateType']) =>
  call(client.models.Child.update(input));

/** UsageDay rows from `since` on, taps parsed: what glow and reports are computed from. */
export async function listUsage(childId: string, since: string): Promise<Day[]> {
  const rows = await call(
    client.models.UsageDay.usageByChild({ childId, date: { ge: since } }, { limit: 100 }),
  );
  return rows.map((r) => ({
    date: r.date,
    taps: parseTaps(r.taps),
    sentences: r.sentences ?? 0,
    maxSentenceLength: r.maxSentenceLength ?? 0,
  }));
}

/** The newest report: the one made or updated last, which is what the parent just asked for after a "Generate now". */
export async function latestReport(childId: string) {
  const rows = await call(
    client.models.Report.reportsByChild({ childId }, { sortDirection: 'DESC', limit: 5 }),
  );
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

/** "Generate report now" for the 7 days ending `endDate` (the parent's own today). `error` is set for known refusals. */
export async function generateReport(childId: string, endDate: string) {
  const data = await call(client.mutations.generateReport({ childId, endDate }));
  return { error: data.error ?? undefined };
}

export type Suggestion = {
  box: { left: number; top: number; width: number; height: number };
  label: string;
  labelLocal: string;
  category: Category;
  confidence: number;
};

const SNAP_TIMEOUT_MS = 45_000;

/**
 * Snap a photo: Rekognition finds objects and Nova names them (see amplify/functions/makeCards).
 * Resolves with `error` set for known refusals (QUOTA_EXCEEDED, …); throws the friendly message
 * when the network fails or the call takes longer than 45 s.
 */
export async function snapPhoto(input: {
  imageKey: string;
  mode: 'single' | 'scene';
  childId: string;
}) {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('timed out')), SNAP_TIMEOUT_MS),
  );
  const res = await Promise.race([client.mutations.makeCards(input), timeout]).catch(
    (e: unknown) => ({ data: null, errors: [e] }),
  );
  if (!res.data) {
    console.error('Bol API error', res.errors);
    throw new Error(FRIENDLY_ERROR);
  }
  return {
    error: res.data.error ?? undefined,
    cards: res.data.cards.filter((c) => c != null) as Suggestion[],
  };
}

export const createCard = (input: Schema['Card']['createType']) =>
  call(client.models.Card.create(input));
export const updateCard = (input: Schema['Card']['updateType']) =>
  call(client.models.Card.update(input));
export const getCard = (id: string) => call(client.models.Card.get({ id }));

/**
 * A computer voice (Polly) for one card. `audio` is the MP3; `error` is set for known refusals
 * (QUOTA_EXCEEDED, …). Throws the friendly message when the network fails.
 */
export async function speakFallback(cardId: string) {
  const data = await call(client.mutations.speakFallback({ cardId }));
  const bytes = data.audio ? Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0)) : undefined;
  return {
    error: data.error ?? undefined,
    audio: bytes && new Blob([bytes], { type: 'audio/mpeg' }),
    needsRecording: !!data.needsRecording,
  };
}

export async function getUsageDay(childId: string, date: string) {
  return (await call(client.models.UsageDay.usageByChild({ childId, date: { eq: date } })))[0];
}

export function saveUsageDay(
  id: string | undefined,
  childId: string,
  date: string,
  totals: UsageTotals,
) {
  // a.json() fields must be sent as a JSON string.
  const input = { childId, date, ...totals, taps: JSON.stringify(totals.taps) };
  return call(
    id ? client.models.UsageDay.update({ id, ...input }) : client.models.UsageDay.create(input),
  );
}

export async function createChild(input: {
  name: string;
  age?: number;
  primaryLanguage: Language;
  secondLanguage?: Language;
}) {
  const child = await call(client.models.Child.create(input));
  const board = await createBoard(child);
  await ensureCoreCards(child, board, []);
  return child;
}

export async function loadBoard(child: Child) {
  const boards = await call(client.models.Board.boardsByChild({ childId: child.id }));
  const board = boards[0] ?? (await createBoard(child));
  // One page is enough: a board holds at most 5×6 cards plus the 8 core words.
  const cards = await call(client.models.Card.cardsByChild({ childId: child.id }, { limit: 500 }));
  return { board, cards: [...cards, ...(await ensureCoreCards(child, board, cards))] };
}

const createBoard = (child: Child) =>
  call(
    client.models.Board.create({
      childId: child.id,
      name: `${child.name}'s board`,
      columns: 4,
      rows: 5,
    }),
  );

/** Creates any missing core cards, so an interrupted seed heals itself on the next load. */
function ensureCoreCards(child: Child, board: Board, cards: Card[]) {
  const have = new Set(cards.filter((c) => c.isCore).map((c) => c.imageKey));
  return Promise.all(
    seedCoreCards(child.primaryLanguage)
      .filter((c) => !have.has(c.imageKey))
      .map((c) => call(client.models.Card.create({ ...c, childId: child.id, boardId: board.id }))),
  );
}
