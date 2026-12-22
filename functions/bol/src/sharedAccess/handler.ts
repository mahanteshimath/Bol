import {
  AdminGetUserCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AppSyncResolverEvent } from 'aws-lambda';
import { getRow, queryAll } from '../shared/db';
import { normalizeEmail, shareProblem, type Caller, type ShareRow } from './access';

type Args = { shareId?: string | null };
type Child = {
  id: string;
  owner: string;
  name: string;
  age?: number;
  primaryLanguage: string;
  secondLanguage?: string;
};
type BoardRow = { columns?: number; rows?: number };
type CardRow = {
  id: string;
  label: string;
  labelLocal?: string;
  language: string;
  category: string;
  imageKey: string;
  gridRow: number;
  gridCol: number;
  isCore: boolean;
  hidden?: boolean;
};
type ReportRow = { stats?: unknown; coachNote?: string; updatedAt: string };

const s3 = new S3Client({});
const cognito = new CognitoIdentityProviderClient({});
const NOT_FOUND = { error: 'NOT_FOUND' };
const PHOTO_URL_SECONDS = 15 * 60;

/** The caller's address as Cognito holds it now: the access token AppSync receives has no email claims. */
async function callerOf(event: AppSyncResolverEvent<Args>): Promise<Caller | undefined> {
  const username = (event.identity as { username?: string } | null)?.username;
  if (!username) return undefined;
  const { UserAttributes = [] } = await cognito.send(
    new AdminGetUserCommand({ UserPoolId: process.env.USER_POOL_ID, Username: username }),
  );
  const attr = (name: string) => UserAttributes.find((a) => a.Name === name)?.Value;
  return { email: attr('email'), emailVerified: attr('email_verified') };
}

/** The share and its child if this caller may see them; otherwise the reason is logged and nothing is returned. */
async function allowed(shareId: string, caller: Caller) {
  const share = await getRow<ShareRow>(process.env.SHARE_TABLE, shareId);
  const child = share && (await getRow<Child>(process.env.CHILD_TABLE, share.childId));
  const problem = shareProblem(share, child?.owner, caller, new Date());
  if (problem || !share || !child) {
    console.warn('Share refused:', problem);
    return undefined;
  }
  return { share, child };
}

/** Everything the caller has been invited to see, newest first. */
async function list(caller: Caller) {
  if (!caller.email) return [];
  // ponytail: the index is an exact match, so this finds rows stored lowercase (createShare does that).
  // A row written in other case through the raw API only hides itself; allowed() still guards access.
  const shares = await queryAll<ShareRow>(
    process.env.SHARE_TABLE,
    'sharesByTherapistEmail',
    'therapistEmail',
    normalizeEmail(caller.email),
  );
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
  const [boards, cards, reports] = await Promise.all([
    queryAll<BoardRow>(process.env.BOARD_TABLE, 'boardsByChildId', 'childId', child.id),
    queryAll<CardRow>(process.env.CARD_TABLE, 'cardsByChildId', 'childId', child.id),
    queryAll<ReportRow>(
      process.env.REPORT_TABLE,
      'reportsByChildIdAndWeekStart',
      'childId',
      child.id,
    ),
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
  const report = reports.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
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

// AppSync turns the returned object into the AWSJSON string itself; stringifying here would double-encode it.
export const handler = async (event: AppSyncResolverEvent<Args>) => {
  const caller = await callerOf(event);
  const { shareId } = event.arguments;
  if (!caller) return shareId ? NOT_FOUND : [];
  return shareId ? await bundle(shareId, caller) : await list(caller);
};
