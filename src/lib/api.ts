import './amplify';
import { generateClient } from 'aws-amplify/data';
import { list, remove } from 'aws-amplify/storage';
import type { Schema } from '../../amplify/data/resource';
import { SHARE_DAYS, normalizeEmail } from '../../amplify/functions/sharedAccess/access';
import type { TileCard } from '../features/board/BoardGrid';
import { seedCoreCards, type Category, type Language } from './grid';
import type { Day } from './stats';
import { parseTaps, type UsageTotals } from './usage';

const client = generateClient<Schema>();

export type Child = Schema['Child']['type'];
export type Board = Schema['Board']['type'];
export type Card = Schema['Card']['type'];
export type Report = Schema['Report']['type'];
export type Share = Schema['Share']['type'];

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
export const updateBoard = (input: Schema['Board']['updateType']) =>
  call(client.models.Board.update(input));

/** The child fields of the add-child and profile forms (see ChildFields). */
export function childInput(f: FormData) {
  const age = Number(f.get('age'));
  return {
    name: String(f.get('name')).trim(),
    age: age > 0 ? age : null,
    primaryLanguage: f.get('primaryLanguage') as Language,
    secondLanguage: (f.get('secondLanguage') as Language) || null,
  };
}

/**
 * Saves a profile. A new home language also renames the 8 core words, which Bol wrote; the parent's
 * own cards keep the names the parent gave them.
 */
export async function saveProfile(child: Child, input: ReturnType<typeof childInput>) {
  const saved = await updateChild({ id: child.id, ...input });
  if (input.primaryLanguage !== child.primaryLanguage) {
    const { cards } = await loadBoard(saved);
    const words = new Map(seedCoreCards(input.primaryLanguage).map((w) => [w.imageKey, w]));
    await Promise.all(
      cards
        .filter((c) => c.isCore && words.has(c.imageKey))
        .map((c) =>
          updateCard({
            id: c.id,
            labelLocal: words.get(c.imageKey)!.labelLocal,
            language: input.primaryLanguage,
          }),
        ),
    );
  }
  return saved;
}

export const listShares = (childId: string) => call(client.models.Share.sharesByChild({ childId }));

/** Invites a therapist for 90 days. The address is stored lowercased: that is how it is looked up. */
export const createShare = (childId: string, email: string) =>
  call(
    client.models.Share.create({
      childId,
      therapistEmail: normalizeEmail(email),
      expiresAt: new Date(Date.now() + SHARE_DAYS * 86_400_000).toISOString(),
      active: true,
    }),
  );
export const revokeShare = (id: string) => call(client.models.Share.update({ id, active: false }));

export type SharedChild = {
  shareId: string;
  childId: string;
  childName: string;
  expiresAt: string;
};
export type SharedBoard = {
  shareId: string;
  expiresAt: string;
  child: { name: string; age?: number; primaryLanguage: string; secondLanguage?: string };
  board: { columns: number; rows: number };
  cards: TileCard[];
  /** Photo links that stop working after 15 minutes. */
  urls: Record<string, string>;
  report: { stats?: unknown; coachNote?: string } | null;
};

/** The children other parents have shared with this user's email address. */
export const sharedWithMe = async (): Promise<SharedChild[]> =>
  JSON.parse(String(await call(client.queries.shared({}))));

/** One shared child, read-only; undefined if the share was revoked, has expired or never existed. */
export async function sharedBoard(shareId: string): Promise<SharedBoard | undefined> {
  const data = JSON.parse(String(await call(client.queries.shared({ shareId }))));
  return data.error ? undefined : data;
}

type Deletable = {
  list(o: { nextToken?: string | null; limit: number }): Promise<{
    data: { id: string }[] | null;
    nextToken?: string | null;
    errors?: unknown[];
  }>;
  delete(i: { id: string }): Promise<{ data: unknown; errors?: unknown[] }>;
};

/**
 * "Delete everything": every row this parent owns, then every file in their private media folder.
 * Safe to run again after a failure: it only finds what is left.
 */
export async function deleteEverything() {
  const models = client.models as unknown as Record<string, Deletable>;
  // Children last, so a run that stops halfway still lists them in Settings to try again.
  for (const name of ['Share', 'UsageDay', 'Report', 'Card', 'Board', 'Child']) {
    const model = models[name];
    const ids: string[] = [];
    let nextToken: string | null | undefined;
    do {
      const page = await model.list({ nextToken, limit: 1000 });
      if (page.errors?.length || !page.data) throw new Error(FRIENDLY_ERROR);
      ids.push(...page.data.map((r) => r.id));
      nextToken = page.nextToken;
    } while (nextToken);
    await Promise.all(ids.map((id) => call(model.delete({ id }))));
  }
  const { items } = await list({
    path: ({ identityId }) => `media/${identityId}/`,
    options: { listAll: true },
  }).catch(() => {
    throw new Error(FRIENDLY_ERROR);
  });
  await Promise.all(items.map((i) => remove({ path: i.path })));
}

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

/** Rings the caregiver's Echo devices through the Bol Alexa skill (NOT_LINKED, TOO_SOON, FAILED). */
export async function alexaHelp() {
  const data = await call(client.mutations.alexaHelp());
  return { error: data.error ?? undefined };
}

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

export async function createChild(input: ReturnType<typeof childInput>) {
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
