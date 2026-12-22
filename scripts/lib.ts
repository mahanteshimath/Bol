/**
 * Shared by scripts/verify-*.ts: throwaway users on a Gen 3 backend, each with their own signed-in
 * Data API client and Bol API caller. Reads the environment:
 *
 *   AMPLIFY_BACKEND_URL, AMPLIFY_BACKEND_PUBLISHABLE_KEY   the backend (`aws amplifygen3 backend info`)
 *   BOL_API_URL     the Bol API, e.g. https://<app>.amplify.app/api (default: `npm run api` on :8787)
 *   BRIDGE_SECRET   only for the Sunday-run check in verify-report
 *
 * Your AWS credentials sign the admin calls (create and delete the test users, set quota counts).
 */
import { randomUUID } from 'node:crypto';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { admin, backendUrl, db, must } from '../functions/bol/src/shared/backend';

export { admin, db, must };
export const API = (process.env.BOL_API_URL ?? 'http://127.0.0.1:8787/api').replace(/\/+$/, '');
const KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '';
const password = `Bol-${randomUUID()}-aA1!`;
const made: string[] = [];

export type TestUser = Awaited<ReturnType<typeof makeUser>>;

/** A new user (email verified unless asked otherwise), signed in. Removed by `removeUsers`. */
export async function makeUser(tag: string, { verified = true } = {}) {
  const email = `bol-${tag}-${Date.now()}-${randomUUID().slice(0, 6)}@mailinator.com`;
  const { data, error } = await admin().createUser({
    email,
    password,
    name: tag,
    data: { emailVerified: verified },
  });
  if (error || !data.user) throw new Error(`createUser: ${JSON.stringify(error)}`);
  made.push(data.user.id);
  return signedIn(data.user.id, email);
}

/** Signs in with a fresh client; `signInError` is set when the backend refuses (e.g. EMAIL_NOT_VERIFIED). */
export async function signedIn(id: string, email: string) {
  const client = createClient(backendUrl(), KEY);
  const { error } = await client.auth.signIn.email({ email, password });
  const token = async () => (await client.auth.getSession()).data?.session?.access_token;
  /** POST to the Bol API as this user. */
  async function api<T extends object = { error?: string }>(
    path: string,
    body: unknown = {},
  ): Promise<T & { status: number }> {
    const t = await token();
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(t && { authorization: `Bearer ${t}` }) },
      body: JSON.stringify(body),
    });
    // Object.assign keeps arrays (the /shared list) as arrays.
    return Object.assign((await res.json().catch(() => ({}))) as T, { status: res.status });
  }
  /** Signed S3 upload into this user's own folder, exactly as the browser does it. */
  async function upload(key: string, body: Buffer | string, contentType: string) {
    const { url } = await api<{ url?: string }>('/media/sign', { op: 'put', key, contentType });
    const res = await fetch(url ?? 'about:blank', {
      method: 'PUT',
      body: typeof body === 'string' ? body : new Blob([new Uint8Array(body)]),
      headers: { 'content-type': contentType },
    });
    if (!res.ok) throw new Error(`upload ${key}: ${res.status}`);
  }
  return {
    id,
    email,
    signInError: error as { code?: string; status?: number } | null,
    from: (table: string) => client.from(table),
    api,
    upload,
    media: (rest: string) => `media/${id}/${rest}`,
  };
}

/** A child with one board, owned by `user`; `card()` adds cards to it. */
export async function seedChild(user: TestUser, name: string, primaryLanguage = 'en') {
  const child = must(
    await user.from('children').insert({ name, age: 6, primaryLanguage }).select().single(),
  ) as { id: string };
  const board = must(
    await user.from('boards').insert({ childId: child.id, name: 'Board' }).select().single(),
  ) as { id: string };
  let col = 0;
  const card = async (fields: Record<string, unknown>) =>
    (
      must(
        await user
          .from('cards')
          .insert({
            childId: child.id,
            boardId: board.id,
            language: primaryLanguage,
            category: 'things',
            imageKey: 'builtin:test',
            audioSource: 'none',
            gridRow: 1,
            gridCol: col++,
            isCore: false,
            ...fields,
          })
          .select()
          .single(),
      ) as { id: string }
    ).id;
  return { childId: child.id, boardId: board.id, card };
}

/** Sets today's (UTC) quota count for a user, as the verify scripts did on the old AiQuota table. */
export const setQuota = async (owner: string, kind: 'scan' | 'speak' | 'report', count: number) =>
  must(
    await db()
      .from('ai_quota')
      .upsert({ owner, kind, day: new Date().toISOString().slice(0, 10), count }),
  );
export const getQuota = async (owner: string, kind: string) =>
  (
    must(
      await db()
        .from('ai_quota')
        .select('count')
        .eq('owner', owner)
        .eq('kind', kind)
        .eq('day', new Date().toISOString().slice(0, 10)),
    ) as { count: number }[]
  )[0]?.count;

/** Deletes every test user; their rows go with them (on delete cascade). Media is removed by the caller. */
export async function removeUsers() {
  for (const userId of made)
    await admin()
      .deleteUser({ userId })
      .catch(() => undefined);
}

const results: boolean[] = [];
export function check(name: string, pass: boolean) {
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
}
export function fail(e: unknown) {
  console.error(e);
  results.push(false);
}
export function finish(what: string): never {
  const failed = results.filter((r) => !r).length;
  console.log(failed ? `${failed} check(s) FAILED` : `All ${results.length} ${what} checks passed`);
  process.exit(failed ? 1 : 0);
}
