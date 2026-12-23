import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { timingSafeEqual } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { help, issueCode, skill, tokenEndpoint, validAuthorize } from './alexa/handler';
import { makeCards } from './makeCards/handler';
import { admin, db, must, userFrom, type User } from './shared/backend';
import { shared } from './sharedAccess/handler';
import { speak } from './speakFallback/handler';
import { generateNow, runForEveryChild } from './weeklyReport/handler';

const s3 = new S3Client({});
const Bucket = () => process.env.MEDIA_BUCKET;
const URL_SECONDS = 15 * 60;

type Env = { Variables: { user: User } };
export const app = new Hono<Env>().basePath('/api');

// Every route checks its own fields; a body that isn't a JSON object is treated as empty.
const body = async (c: Context): Promise<Record<string, string | undefined>> => {
  const json: unknown = await c.req.json().catch(() => undefined);
  return json && typeof json === 'object' ? (json as Record<string, string>) : {};
};

/** The bridge Lambda (weekly schedule, Alexa directives) proves itself with a shared secret. */
const fromBridge = (c: Context) => {
  const [got, want] = [c.req.header('x-bol-bridge') ?? '', process.env.BRIDGE_SECRET ?? ''];
  return (
    want.length >= 32 &&
    got.length === want.length &&
    timingSafeEqual(Buffer.from(got), Buffer.from(want))
  );
};

// ---- Routes without a Bol session: health, Alexa's OAuth calls and the bridge. ----

// Daily keep-awake + DB reachability check; call at most once/day so the Basic-plan 100 BCU-h cap stays safe.
app.get('/health', async (c) => {
  must(await db().from('ai_quota').select('day').limit(1));
  c.header('cache-control', 'no-store');
  return c.json({ ok: true });
});

app.get('/oauth/authorize', (c) => {
  const q = c.req.query();
  if (!validAuthorize(q)) return c.text('Bad request', 400);
  // The signed-in parent agrees on the app's own page, which then asks /oauth/code for the code.
  return c.redirect(`/alexa/link?${new URLSearchParams(q as Record<string, string>)}`);
});

app.post('/oauth/token', async (c) => {
  const form = Object.fromEntries(
    Object.entries(await c.req.parseBody()).filter(([, v]) => typeof v === 'string'),
  ) as Record<string, string>;
  const { status, body: reply } = await tokenEndpoint(form, c.req.header('authorization'));
  c.header('cache-control', 'no-store');
  return c.json(reply, status);
});

app.post('/cron/weekly', async (c) => {
  if (!fromBridge(c)) return c.json({ error: 'FORBIDDEN' }, 403);
  return c.json({ reports: await runForEveryChild() });
});

app.post('/alexa/directive', async (c) => {
  if (!fromBridge(c)) return c.json({ error: 'FORBIDDEN' }, 403);
  return c.json(await skill(await c.req.json()));
});

// ---- Everything else needs the parent's (or therapist's) access token. ----

app.use('*', async (c, next) => {
  const user = await userFrom(c.req.header('authorization'));
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401);
  c.set('user', user);
  await next();
});

app.post('/make-cards', async (c) => c.json(await makeCards(c.var.user.id, await body(c))));
app.post('/speak', async (c) => c.json(await speak(c.var.user.id, (await body(c)).cardId)));
app.post('/report', async (c) => c.json(await generateNow(c.var.user.id, await body(c))));
app.post('/shared', async (c) => {
  const { email, emailVerified } = c.var.user;
  return c.json(await shared({ email, emailVerified }, (await body(c)).shareId));
});
app.post('/alexa/help', async (c) => c.json(await help(c.var.user.id)));
app.post('/oauth/code', async (c) => c.json(await issueCode(c.var.user.id, await body(c))));

/** Media lives under media/{userId}/ in a private bucket; the app reaches it only through these links. */
const ownKey = (user: User, key: unknown) =>
  typeof key === 'string' &&
  key.startsWith(`media/${user.id}/`) &&
  /^[\w./-]+$/.test(key) &&
  !key.includes('..');

app.post('/media/sign', async (c) => {
  const { op, key, contentType } = await body(c);
  if (!ownKey(c.var.user, key)) return c.json({ error: 'FORBIDDEN' }, 403);
  const Key = key as string;
  if (op === 'get')
    return c.json({
      url: await getSignedUrl(s3, new GetObjectCommand({ Bucket: Bucket(), Key }), {
        expiresIn: URL_SECONDS,
      }),
    });
  if (op === 'put')
    return c.json({
      url: await getSignedUrl(
        s3,
        new PutObjectCommand({
          Bucket: Bucket(),
          Key,
          ContentType: typeof contentType === 'string' ? contentType : undefined,
        }),
        { expiresIn: URL_SECONDS },
      ),
    });
  if (op === 'delete') {
    await s3.send(new DeleteObjectCommand({ Bucket: Bucket(), Key }));
    return c.json({});
  }
  return c.json({ error: 'BAD_REQUEST' }, 400);
});

async function deleteAllMedia(uid: string) {
  let ContinuationToken: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({ Bucket: Bucket(), Prefix: `media/${uid}/`, ContinuationToken }),
    );
    const Objects = (page.Contents ?? []).map(({ Key }) => ({ Key }));
    if (Objects.length)
      await s3.send(new DeleteObjectsCommand({ Bucket: Bucket(), Delete: { Objects } }));
    ContinuationToken = page.NextContinuationToken;
  } while (ContinuationToken);
}

app.post('/media/delete-all', async (c) => {
  await deleteAllMedia(c.var.user.id);
  return c.json({});
});

/** Settings > Delete account: photos and voices first, then the user; every table cascades from it. */
app.post('/account/delete', async (c) => {
  await deleteAllMedia(c.var.user.id);
  const { error } = await admin().deleteUser({ userId: c.var.user.id });
  if (error) {
    console.error('deleteUser failed', error);
    return c.json({ error: 'FAILED' }, 500);
  }
  return c.json({});
});

app.onError((e, c) => {
  console.error('Bol API error', c.req.path, e);
  return c.json({ error: 'FAILED' }, 500);
});
