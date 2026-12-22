/**
 * Live check of therapist sharing on a Gen 3 backend. Creates a parent, a therapist and a stranger,
 * shares one child, and checks who can see what, revoke and expiry. See scripts/lib.ts.
 *
 *   npx tsx scripts/verify-share.ts
 *
 * Your AWS credentials only sign the admin calls (create, verify and delete the test users).
 */
import { normalizeEmail } from '../functions/bol/src/sharedAccess/access';
import {
  admin,
  check,
  db,
  fail,
  finish,
  makeUser,
  must,
  removeUsers,
  seedChild,
  signedIn,
  type TestUser,
} from './lib';

type Listed = { shareId: string; childName: string }[];
type Bundle = {
  error?: string;
  child?: { name: string };
  cards?: { label: string; imageKey: string }[];
  urls?: Record<string, string>;
  report?: { coachNote?: string } | null;
};
const list = (u: TestUser) => u.api<Listed>('/shared');
const open = (u: TestUser, shareId: string) => u.api<Bundle>('/shared', { shareId });
const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

try {
  const parent = await makeUser('share-parent');
  let therapist = await makeUser('share-therapist', { verified: false });
  const stranger = await makeUser('share-stranger');

  const { childId, card } = await seedChild(parent, 'Sharey Test', 'hi');
  const key = parent.media('images/share-test.webp');
  await parent.upload(key, 'photo', 'image/webp');
  await card({ label: 'cup', imageKey: key });
  await card({ label: 'secret', hidden: true });
  // Reports are written only by the server (parents can read and delete them).
  must(
    await db()
      .from('reports')
      .insert({
        owner: parent.id,
        childId,
        weekStart: '2026-01-05',
        stats: { total: 3 },
        coachNote: 'Sharey used the board.',
      }),
  );
  // A parent typing the address in capitals: this is what createShare stores.
  const share = must(
    await parent
      .from('shares')
      .insert({
        childId,
        therapistEmail: normalizeEmail(` ${therapist.email.toUpperCase()} `),
        expiresAt: days(90),
        active: true,
      })
      .select()
      .single(),
  ) as { id: string };
  check(
    'the parent cannot hand a share to another owner',
    !!(await parent.from('shares').update({ owner: stranger.id }).eq('id', share.id)).error,
  );
  check(
    'a share cannot be longer than 90 days',
    !!(
      await parent
        .from('shares')
        .insert({ childId, therapistEmail: therapist.email, expiresAt: days(91), active: true })
    ).error,
  );

  check(
    'an unverified address cannot sign in',
    therapist.signInError?.code === 'EMAIL_NOT_VERIFIED',
  );
  check('without a session /shared is UNAUTHORIZED', (await list(therapist)).status === 401);

  must(await admin().updateUser({ userId: therapist.id, data: { emailVerified: true } }));
  therapist = await signedIn(therapist.id, therapist.email);
  const listed = await list(therapist);
  check(
    'the therapist sees the shared child',
    listed.length === 1 && listed[0].shareId === share.id && listed[0].childName === 'Sharey Test',
  );
  const bundle = await open(therapist, share.id);
  check('the therapist reads the board', bundle.child?.name === 'Sharey Test');
  check(
    'hidden cards are left out',
    bundle.cards?.map((c) => c.label).join() === 'cup' &&
      !JSON.stringify(bundle).includes('secret'),
  );
  check('the latest report comes along', bundle.report?.coachNote === 'Sharey used the board.');
  const url = bundle.urls?.[key];
  const photo = url ? await fetch(url) : undefined;
  check('the photo link works', photo?.status === 200 && (await photo.text()) === 'photo');
  check(
    'the therapist cannot read the share row itself',
    !(await therapist.from('shares').select().eq('id', share.id)).data?.length,
  );
  check(
    'the therapist cannot read the child row directly',
    !(await therapist.from('children').select().eq('id', childId)).data?.length,
  );
  check(
    'the therapist cannot change the child',
    !(await therapist.from('children').update({ name: 'changed' }).eq('id', childId).select()).data
      ?.length,
  );
  check(
    "the therapist cannot sign a link to the parent's photo",
    (await therapist.api('/media/sign', { op: 'get', key })).status === 403,
  );

  check('a stranger sees nothing', (await list(stranger)).length === 0);
  check(
    'a stranger with the share id gets NOT_FOUND',
    (await open(stranger, share.id)).error === 'NOT_FOUND',
  );
  check(
    "a stranger cannot share someone else's child",
    !!(
      await stranger
        .from('shares')
        .insert({ childId, therapistEmail: stranger.email, expiresAt: days(90), active: true })
    ).error,
  );

  must(await parent.from('shares').update({ active: false }).eq('id', share.id));
  const expired = must(
    await parent
      .from('shares')
      .insert({ childId, therapistEmail: therapist.email, expiresAt: days(-1), active: true })
      .select()
      .single(),
  ) as { id: string };

  check('after revoke the list is empty', (await list(therapist)).length === 0);
  check(
    'after revoke the board is NOT_FOUND',
    (await open(therapist, share.id)).error === 'NOT_FOUND',
  );
  check('an expired share is NOT_FOUND', (await open(therapist, expired.id)).error === 'NOT_FOUND');
  await parent.api('/media/delete-all');
} catch (e) {
  fail(e);
} finally {
  await removeUsers();
}
finish('share');
