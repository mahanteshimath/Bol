import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { db, must, UUID } from '../shared/backend';
import { normalizeEmail, shareProblem, type Caller, type ShareRow } from './access';

type Child = {
  id: string;
  owner: string;
  name: string;
  age?: number | null;
  primaryLanguage: string;
  secondLanguage?: string | null;
};
type BoardRow = { columns?: number; rows?: number };
type CardRow = {
  id: string;
  label: string;
  labelLocal?: string | null;
  language: string;
  category: string;
  imageKey: string;
  gridRow: number;
  gridCol: number;
  isCore: boolean;
  hidden?: boolean | null;
};
type ReportRow = { stats?: unknown; coachNote?: string | null };

const s3 = new S3Client({});
const NOT_FOUND = { error: 'NOT_FOUND' };
const PHOTO_URL_SECONDS = 15 * 60;

/** The share and its child if this caller may see them; otherwise the reason is logged and nothing is returned. */
async function allowed(shareId: string, caller: Caller) {
  if (!UUID.test(shareId)) return undefined;
  const share = must(
    await db().from('shares').select('*').eq('id', shareId).maybeSingle(),
  ) as ShareRow | null;
  const child =
    share &&
    (must(
      await db().from('children').select('*').eq('id', share.childId).maybeSingle(),
    ) as Child | null);
  const problem = shareProblem(share ?? undefined, child?.owner, caller, new Date());
  if (problem || !share || !child) {
    console.warn('Share refused:', problem);
    return undefined;
  }
  return { share, child };
}

/** Everything the caller has been invited to see, newest first. */
async function list(caller: Caller) {
  if (!caller.email) return [];
  // ponytail: an exact match, so this finds rows stored lowercase (the app does that).
  // A row written in other case through the raw API only hides itself; allowed() still guards access.
  const shares = must(
    await db().from('shares').select('id').eq('therapistEmail', normalizeEmail(caller.email)),
  ) as { id: string }[];
  const found = await Promise.all(shares.map((s) => allowed(s.id, caller)));
  return found
    .filter((f) => f !== undefined)
    .map(({ share, child }) => ({
      shareId: share.id,
      childId: child.id,
      childName: child.name,
      expiresAt: share.expiresAt,
    }))
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt));
}

/** One shared child, read-only: profile, board, cards, short-lived photo links and the latest report. */
async function bundle(shareId: string, caller: Caller) {
  const ok = await allowed(shareId, caller);
  if (!ok) return NOT_FOUND;
  const { share, child } = ok;
  const of = (table: string, columns: string) =>
    db().from(table).select(columns).eq('childId', child.id).eq('owner', child.owner);
  const [boards, cards, reports] = await Promise.all([
    of('boards', 'columns, rows')
      .limit(1)
      .then((r) => must(r) as unknown as BoardRow[]),
    of(
      'cards',
      'id, label, labelLocal, language, category, imageKey, gridRow, gridCol, isCore, hidden',
    ).then((r) => must(r) as unknown as CardRow[]),
    of('reports', 'stats, coachNote')
      .order('updatedAt', { ascending: false })
      .limit(1)
      .then((r) => must(r) as unknown as ReportRow[]),
  ]);
  const shown = cards
    .filter((c) => !c.hidden)
    .map((c) => ({
      id: c.id,
      label: c.label,
      labelLocal: c.labelLocal,
      language: c.language,
      category: c.category,
      imageKey: c.imageKey,
      gridRow: c.gridRow,
      gridCol: c.gridCol,
      isCore: c.isCore,
    }));
  // Photos are private, so the therapist gets links that stop working after 15 minutes.
  const urls: Record<string, string> = {};
  await Promise.all(
    shown
      .filter((c) => c.imageKey.startsWith('media/'))
      .map(async (c) => {
        urls[c.imageKey] = await getSignedUrl(
          s3,
          new GetObjectCommand({ Bucket: process.env.MEDIA_BUCKET, Key: c.imageKey }),
          { expiresIn: PHOTO_URL_SECONDS },
        );
      }),
  );
  const report = reports[0];
  return {
    shareId: share.id,
    expiresAt: share.expiresAt,
    child: {
      name: child.name,
      age: child.age,
      primaryLanguage: child.primaryLanguage,
      secondLanguage: child.secondLanguage,
    },
    board: { columns: boards[0]?.columns ?? 4, rows: boards[0]?.rows ?? 5 },
    cards: shown,
    urls,
    report: report ? { stats: report.stats, coachNote: report.coachNote } : null,
  };
}

/** POST /api/shared: the list of shares for the caller's verified email, or one shared child. */
export const shared = (caller: Caller, shareId?: unknown) =>
  typeof shareId === 'string' && shareId ? bundle(shareId, caller) : list(caller);
