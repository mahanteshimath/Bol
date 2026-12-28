import { SHARE_DAYS, normalizeEmail } from '../../functions/bol/src/sharedAccess/access';
import type { TileCard } from '../features/board/BoardGrid';
import { apiCall, backend } from './backend';
import { seedCoreCards, type Category, type Language } from './grid';
import type { Day } from './stats';
import { parseTaps, type UsageTotals } from './usage';

// Rows as the Data API returns them (migrations/*.sql). Every table has owner-only row-level security.
type Row = { id: string; owner: string; createdAt: string; updatedAt: string };
export type Child = Row & {
  name: string;
  age?: number | null;
  primaryLanguage: Language;
  secondLanguage?: Language | null;
  avatarKey?: string | null;
  glow?: boolean | null;
  scanMs?: number | null;
  dwellMs?: number | null;
  bigTiles?: boolean | null;
  needsRow?: boolean | null;
  helpButton?: boolean | null;
};
export type Board = Row & {
  childId: string;
  name: string;
  columns?: number | null;
  rows?: number | null;
};
export type Card = Row & {
  childId: string;
  boardId: string;
  label: string;
  labelLocal?: string | null;
  language: Language;
  category: Category;
  imageKey: string;
  audioKey?: string | null;
  audioSource: 'parent' | 'polly' | 'none';
  gridRow: number;
  gridCol: number;
  isCore: boolean;
  hidden?: boolean | null;
};
export type Report = Row & {
  childId: string;
  weekStart: string;
  stats?: unknown;
  coachNote?: string | null;
};
export type Share = Row & {
  childId: string;
  therapistEmail: string;
  expiresAt: string;
  active: boolean;
};
type UsageRow = Row & {
  childId: string;
  date: string;
  taps?: unknown;
  sentences?: number | null;
  maxSentenceLength?: number | null;
  newCardIds?: string[] | null;
};
type Update<T> = { id: string } & Partial<Omit<T, 'id' | 'owner' | 'createdAt' | 'updatedAt'>>;
type Create<T> = Omit<T, 'id' | 'owner' | 'createdAt' | 'updatedAt'>;

export const FRIENDLY_ERROR =
  "We couldn't reach Bol just now. Please check your connection and try again.";

/** Unwraps the Data API's { data, error } and turns any failure into one friendly message. */
async function call<T>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const res = await Promise.resolve(p).catch((e: unknown) => ({ data: null, error: e }));
  if (res.error || res.data == null) {
    console.error('Bol API error', res.error);
    throw new Error(FRIENDLY_ERROR);
  }
  return res.data as T;
}

/** The Bol API under /api (AI, voice, reports, shares, Alexa), with the same friendly failure. */
async function api<T>(path: string, body?: unknown): Promise<T> {
  return apiCall<T>(path, body).catch((e: unknown) => {
    console.error('Bol API error', e);
    throw new Error(FRIENDLY_ERROR);
  });
}

const table = (name: string) => backend.from(name);
const insert = <T>(name: string, row: object) => call<T>(table(name).insert(row).select().single());
const update = <T>(name: string, { id, ...rest }: { id: string } & Record<string, unknown>) =>
  call<T>(table(name).update(rest).eq('id', id).select().single());

/** Every user gets a `parent` profile row once, on first sign-in. */
export async function ensureProfile(userId: string) {
  const { data } = await table('profiles').select('owner').eq('owner', userId);
  if (data?.length) return;
  const { error } = await table('profiles').insert({ owner: userId });
  // WRITE_CONFLICT: another tab created it first.
  if (error && (error as { code?: string }).code !== 'WRITE_CONFLICT')
    console.error('profile', error);
}

export const listChildren = () => call<Child[]>(table('children').select().order('createdAt'));
export const getChild = (id: string) =>
  call<Child>(table('children').select().eq('id', id).single());
export const updateChild = (input: Update<Child>) => update<Child>('children', input);
export const updateBoard = (input: Update<Board>) => update<Board>('boards', input);

/** The child fields of the add-child and profile forms (see ChildFields). */
export function childInput(f: FormData) {
  const age = Number(f.get('age'));
  return {
    name: String(f.get('name')).trim(),
    age: Number.isInteger(age) && age > 0 && age < 150 ? age : null,
    primaryLanguage: f.get('primaryLanguage') as Language,
  };
}

/** Fields that drop a card's computer voice, so a new one is made from its new word. */
export const newVoice = (card: Pick<Card, 'audioSource'>) =>
  card.audioSource === 'polly' ? { audioKey: null, audioSource: 'none' as const } : {};

/**
 * Saves a profile. A new home language also renames the 8 core words, which Bol wrote; the parent's
 * own cards keep the names the parent gave them. Computer voices of the renamed words are made
 * again; a parent's recording is never thrown away.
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
            ...newVoice(c),
          }),
        ),
    );
  }
  return saved;
}

export const listShares = (childId: string) =>
  call<Share[]>(table('shares').select().eq('childId', childId));

/** Invites a therapist for 90 days. The address is stored lowercased: that is how it is looked up. */
export const createShare = (childId: string, email: string) =>
  insert<Share>('shares', {
    childId,
    therapistEmail: normalizeEmail(email),
    expiresAt: new Date(Date.now() + SHARE_DAYS * 86_400_000).toISOString(),
    active: true,
  });
export const revokeShare = (id: string) => update<Share>('shares', { id, active: false });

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
export const sharedWithMe = () => api<SharedChild[]>('/shared');

/** One shared child, read-only; undefined if the share was revoked, has expired or never existed. */
export async function sharedBoard(shareId: string): Promise<SharedBoard | undefined> {
  const data = await api<SharedBoard & { error?: string }>('/shared', { shareId });
  return data.error ? undefined : data;
}

/**
 * "Delete everything": every row this parent owns, then every file in their private media folder.
 * Safe to run again after a failure: it only finds what is left. Row-level security limits each
 * delete to the parent's own rows.
 */
export async function deleteEverything() {
  // Children last, so a run that stops halfway still lists them in Settings to try again.
  for (const name of ['shares', 'usage_days', 'reports', 'cards', 'boards', 'children'])
    await call(table(name).delete().not('id', 'is', null).select('id'));
  await api('/media/delete-all');
}

/** Removes the sign-in itself (and, by cascade, anything left), then the session on this device. */
export async function deleteAccount() {
  const { error } = await api<{ error?: string }>('/account/delete');
  if (error) throw new Error(FRIENDLY_ERROR);
  await backend.auth.signOut();
}

/** UsageDay rows from `since` on, taps parsed: what glow and reports are computed from. */
export async function listUsage(childId: string, since: string): Promise<Day[]> {
  const rows = await call<UsageRow[]>(
    table('usage_days').select().eq('childId', childId).gte('date', since).limit(100),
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
  const rows = await call<Report[]>(
    table('reports')
      .select()
      .eq('childId', childId)
      .order('updatedAt', { ascending: false })
      .limit(1),
  );
  return rows[0];
}

/** "Generate report now" for the 7 days ending `endDate` (the parent's own today). `error` is set for known refusals. */
export async function generateReport(childId: string, endDate: string) {
  const data = await api<{ error?: string }>('/report', { childId, endDate });
  return { error: data.error ?? undefined };
}

export type Suggestion = {
  box: { left: number; top: number; width: number; height: number };
  label: string;
  labelLocal: string;
  category: Category;
  confidence: number;
  /** The server's self-check doubts this word; the parent is asked to check it. */
  doubtful?: boolean;
  /** The home word the model first gave, when Bol swapped it for another or dropped it. */
  replaced?: string;
  /** `fixed`: Bol used its household word list instead. `english`: the word couldn't be verified, so the field is empty. */
  wordNote?: 'fixed' | 'english';
};

const SNAP_TIMEOUT_MS = 45_000;

/**
 * Snap a photo: Rekognition finds objects and Nova names them (see functions/bol/src/makeCards).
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
  const res = await Promise.race([
    apiCall<{ error?: string; cards?: Suggestion[] }>('/make-cards', input),
    timeout,
  ]).catch((e: unknown) => {
    console.error('Bol API error', e);
    throw new Error(FRIENDLY_ERROR);
  });
  return { error: res.error ?? undefined, cards: res.cards ?? [] };
}

export const createCard = (input: Create<Card>) => insert<Card>('cards', input);
export const updateCard = (input: Update<Card>) => update<Card>('cards', input);
export const getCard = (id: string) => call<Card>(table('cards').select().eq('id', id).single());

/** Rings the caregiver's Echo devices through the Bol Alexa skill (NOT_LINKED, TOO_SOON, FAILED). */
export async function alexaHelp() {
  const data = await api<{ error?: string }>('/alexa/help');
  return { error: data.error ?? undefined };
}

/**
 * A computer voice (Polly) for one card. `audio` is the MP3; `error` is set for known refusals
 * (QUOTA_EXCEEDED, …). Throws the friendly message when the network fails.
 */
export async function speakFallback(cardId: string) {
  const data = await api<{ error?: string; audio?: string; needsRecording?: boolean }>('/speak', {
    cardId,
  });
  const bytes = data.audio ? Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0)) : undefined;
  return {
    error: data.error ?? undefined,
    audio: bytes && new Blob([bytes], { type: 'audio/mpeg' }),
    needsRecording: !!data.needsRecording,
  };
}

export async function getUsageDay(childId: string, date: string) {
  return (
    await call<UsageRow[]>(table('usage_days').select().eq('childId', childId).eq('date', date))
  )[0];
}

export function saveUsageDay(
  id: string | undefined,
  childId: string,
  date: string,
  totals: UsageTotals,
) {
  const input = { childId, date, ...totals };
  return id
    ? update<UsageRow>('usage_days', { id, ...input })
    : insert<UsageRow>('usage_days', input);
}

export async function createChild(input: ReturnType<typeof childInput>) {
  const child = await insert<Child>('children', input);
  const board = await createBoard(child);
  await ensureCoreCards(child, board, []);
  return child;
}

export async function loadBoard(child: Child) {
  const boards = await call<Board[]>(table('boards').select().eq('childId', child.id).limit(1));
  const board = boards[0] ?? (await createBoard(child));
  // One page is enough: a board holds at most 5×6 cards plus the 8 core words.
  const cards = await call<Card[]>(table('cards').select().eq('childId', child.id).limit(500));
  return { board, cards: [...cards, ...(await ensureCoreCards(child, board, cards))] };
}

const createBoard = (child: Child) =>
  insert<Board>('boards', {
    childId: child.id,
    name: `${child.name}'s board`,
    columns: 4,
    rows: 5,
  });

/** Creates any missing core cards, so an interrupted seed heals itself on the next load. */
function ensureCoreCards(child: Child, board: Board, cards: Card[]) {
  const have = new Set(cards.filter((c) => c.isCore).map((c) => c.imageKey));
  return Promise.all(
    seedCoreCards(child.primaryLanguage)
      .filter((c) => !have.has(c.imageKey))
      .map((c) => createCard({ ...c, childId: child.id, boardId: board.id })),
  );
}
