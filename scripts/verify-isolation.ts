/**
 * Proves owner isolation on a Gen 3 backend: user B must not read, change or delete user A's rows
 * (row-level security) or media (the Bol API signs only keys under the caller's own folder).
 * Creates two throwaway users and removes them after. See scripts/lib.ts for the environment;
 * MEDIA_BUCKET is also needed (your credentials check the files are gone after account deletion).
 *
 *   npx tsx scripts/verify-isolation.ts
 */
import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { check, fail, finish, makeUser, removeUsers } from './lib';

const one = async (p: PromiseLike<{ data: unknown; error: unknown }>) => {
  const { data, error } = await p;
  return { rows: Array.isArray(data) ? data : data ? [data] : [], error };
};

try {
  const a = await makeUser('isolation-a');
  const b = await makeUser('isolation-b');

  const child = (
    await one(a.from('children').insert({ name: 'Isolation A', primaryLanguage: 'en' }).select())
  ).rows[0] as { id: string };
  const board = (
    await one(a.from('boards').insert({ childId: child.id, name: 'A board' }).select())
  ).rows[0] as { id: string };
  const card = (
    await one(
      a
        .from('cards')
        .insert({
          childId: child.id,
          boardId: board.id,
          label: 'cup',
          language: 'en',
          category: 'things',
          imageKey: 'builtin:more',
          audioSource: 'none',
          gridRow: 0,
          gridCol: 0,
          isCore: false,
        })
        .select(),
    )
  ).rows[0] as { id: string };
  const key = a.media('images/isolation.txt');
  await a.upload(key, 'private', 'text/plain');
  const read = async (u: typeof a) => {
    const { url } = await u.api<{ url?: string }>('/media/sign', { op: 'get', key });
    return url ? (await fetch(url)).text() : undefined;
  };

  check(
    'A can read own child',
    (await one(a.from('children').select().eq('id', child.id))).rows.length === 1,
  );
  check('A can read own media file', (await read(a)) === 'private');

  check(
    "B's list does not include A's child",
    !(await one(b.from('children').select())).rows.some(
      (c) => (c as { id: string }).id === child.id,
    ),
  );
  check(
    "B cannot get A's child",
    (await one(b.from('children').select().eq('id', child.id))).rows.length === 0,
  );
  check(
    "B's cards for A's child are empty",
    (await one(b.from('cards').select().eq('childId', child.id))).rows.length === 0,
  );
  check(
    "B cannot update A's child",
    (await one(b.from('children').update({ name: 'changed by B' }).eq('id', child.id).select()))
      .rows.length === 0,
  );
  check(
    "B cannot delete A's card",
    (await one(b.from('cards').delete().eq('id', card.id).select())).rows.length === 0,
  );
  check(
    "B cannot add a card to A's child",
    !!(
      await one(
        b.from('cards').insert({
          childId: child.id,
          boardId: board.id,
          label: 'x',
          language: 'en',
          category: 'things',
          imageKey: 'builtin:more',
          audioSource: 'none',
          gridRow: 0,
          gridCol: 1,
          isCore: false,
        }),
      )
    ).error,
  );
  check(
    'B cannot create a row owned by A',
    !!(await one(b.from('children').insert({ owner: a.id, name: 'forged', primaryLanguage: 'en' })))
      .error,
  );
  for (const t of ['ai_quota', 'alexa_links', 'oauth_codes'])
    check(
      `B cannot read the server-only table ${t}`,
      (await one(b.from(t).select())).rows.length === 0,
    );
  check("B cannot read A's media file", (await read(b)) === undefined);
  for (const op of ['put', 'delete'])
    check(
      `B cannot ${op} A's media file`,
      (await b.api('/media/sign', { op, key, contentType: 'text/plain' })).status === 403,
    );
  check(
    'B cannot reach A\'s folder with ".."',
    (await b.api('/media/sign', { op: 'get', key: b.media(`../${a.id}/images/isolation.txt`) }))
      .status === 403,
  );
  await b.api('/media/delete-all');

  const after = (await one(a.from('children').select().eq('id', child.id))).rows[0] as {
    name?: string;
  };
  check(
    "A's data and media are unchanged",
    after?.name === 'Isolation A' &&
      (await one(a.from('cards').select().eq('id', card.id))).rows.length === 1 &&
      (await read(a)) === 'private',
  );
  // Also the "Delete my account" path: removes A's media, then A (rows cascade).
  check('A can delete their account', !(await a.api<{ error?: string }>('/account/delete')).error);
  check(
    "A's media is gone after account deletion",
    await new S3Client({})
      .send(new HeadObjectCommand({ Bucket: process.env.MEDIA_BUCKET, Key: key }))
      .then(
        () => false,
        (e: Error) => e.name === 'NotFound',
      ),
  );
} catch (e) {
  fail(e);
} finally {
  await removeUsers();
}
finish('isolation');
