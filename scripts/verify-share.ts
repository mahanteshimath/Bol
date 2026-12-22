/**
 * Live check of therapist sharing on a deployed backend (reads amplify_outputs.json). Creates a parent,
 * a therapist and a stranger, shares one child, and checks who can see what, revoke and expiry.
 *
 *   $env:AWS_PROFILE='hackathon'; npx tsx scripts/verify-share.ts
 *
 * Your AWS profile is only used for the admin calls (confirm, verify email, delete test users).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Amplify } from 'aws-amplify';
import { fetchAuthSession, signIn, signOut } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import {
  AdminConfirmSignUpCommand,
  AdminDeleteUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Schema } from '../amplify/data/resource';
import { normalizeEmail } from '../amplify/functions/sharedAccess/access';

const outputs = JSON.parse(readFileSync('amplify_outputs.json', 'utf8'));
Amplify.configure(outputs);
const client = generateClient<Schema>();
const { aws_region: region, user_pool_id: poolId, user_pool_client_id: clientId } = outputs.auth;
const Bucket: string = outputs.storage.bucket_name;
const cognito = new CognitoIdentityProviderClient({ region });

const password = `Bol-${randomUUID()}-aA1!`;
const stamp = Date.now();
const [parent, therapist, stranger] = ['parent', 'therapist', 'stranger'].map(
  (x) => `bol-share-${x}-${stamp}@example.com`,
);
const results: boolean[] = [];
const check = (name: string, pass: boolean) => {
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
};

async function signInAs(email: string) {
  await signOut();
  await signIn({ username: email, password });
  const s = await fetchAuthSession();
  return { identityId: s.identityId!, s3: new S3Client({ region, credentials: s.credentials! }) };
}
const verifyEmail = (email: string) =>
  cognito.send(
    new AdminUpdateUserAttributesCommand({
      UserPoolId: poolId,
      Username: email,
      UserAttributes: [{ Name: 'email_verified', Value: 'true' }],
    }),
  );
function must<T>(r: { data: T | null; errors?: unknown }): T {
  if (!r.data) throw new Error(JSON.stringify(r.errors));
  return r.data;
}

type Listed = { shareId: string; childName: string }[];
type Bundle = {
  error?: string;
  child?: { name: string };
  cards?: { label: string; imageKey: string }[];
  urls?: Record<string, string>;
  report?: { coachNote?: string } | null;
};
const shared = async <T>(shareId?: string): Promise<T> =>
  JSON.parse(String(must(await client.queries.shared(shareId ? { shareId } : {}))));

const cleanup: (() => Promise<unknown>)[] = [];
let forgedId: string | undefined; // owned by the stranger, so deleted as the stranger
try {
  for (const email of [parent, therapist, stranger]) {
    await cognito.send(
      new SignUpCommand({
        ClientId: clientId,
        Username: email,
        Password: password,
        UserAttributes: [{ Name: 'email', Value: email }],
      }),
    );
    await cognito.send(new AdminConfirmSignUpCommand({ UserPoolId: poolId, Username: email }));
  }
  await verifyEmail(stranger); // the therapist stays unverified until the check below

  const a = await signInAs(parent);
  const child = must(
    await client.models.Child.create({ name: 'Sharey Test', age: 6, primaryLanguage: 'hi' }),
  );
  cleanup.push(() => client.models.Child.delete({ id: child.id }));
  const Key = `media/${a.identityId}/images/share-test.webp`;
  await a.s3.send(new PutObjectCommand({ Bucket, Key, Body: 'photo', ContentType: 'image/webp' }));
  cleanup.push(() => a.s3.send(new DeleteObjectCommand({ Bucket, Key })));
  const cardInput = {
    childId: child.id,
    boardId: randomUUID(),
    language: 'hi' as const,
    category: 'things' as const,
    audioSource: 'none' as const,
    gridRow: 0,
    isCore: false,
  };
  for (const c of [
    { label: 'cup', imageKey: Key, gridCol: 0 },
    { label: 'secret', imageKey: 'builtin:test', gridCol: 1, hidden: true },
  ]) {
    const card = must(await client.models.Card.create({ ...cardInput, ...c }));
    cleanup.push(() => client.models.Card.delete({ id: card.id }));
  }
  const report = must(
    await client.models.Report.create({
      childId: child.id,
      weekStart: '2026-01-05',
      stats: JSON.stringify({ total: 3 }),
      coachNote: 'Sharey used the board.',
    }),
  );
  cleanup.push(() => client.models.Report.delete({ id: report.id }));

  const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  // A parent typing the address in capitals: this is what createShare stores.
  const share = must(
    await client.models.Share.create({
      childId: child.id,
      therapistEmail: normalizeEmail(` ${therapist.toUpperCase()} `),
      expiresAt: days(90),
      active: true,
    }),
  );
  cleanup.push(() => client.models.Share.delete({ id: share.id }));
  const reassign = await client.models.Share.update({
    id: share.id,
    owner: 'someone-else',
  } as Schema['Share']['updateType']);
  check('the parent cannot hand a share to another owner', !!reassign.errors?.length);

  await signInAs(therapist);
  check('an unverified address sees nothing', (await shared<Listed>()).length === 0);
  check(
    'an unverified address gets NOT_FOUND',
    (await shared<Bundle>(share.id)).error === 'NOT_FOUND',
  );

  await verifyEmail(therapist);
  await signInAs(therapist);
  const list = await shared<Listed>();
  check(
    'the therapist sees the shared child',
    list.length === 1 && list[0].shareId === share.id && list[0].childName === 'Sharey Test',
  );
  const bundle = await shared<Bundle>(share.id);
  check('the therapist reads the board', bundle.child?.name === 'Sharey Test');
  check(
    'hidden cards are left out',
    bundle.cards?.map((c) => c.label).join() === 'cup' &&
      !JSON.stringify(bundle).includes('secret'),
  );
  check('the latest report comes along', bundle.report?.coachNote === 'Sharey used the board.');
  const url = bundle.urls?.[Key];
  const photo = url ? await fetch(url) : undefined;
  check('the photo link works', photo?.status === 200 && (await photo.text()) === 'photo');
  check(
    'the therapist cannot read the Share row itself',
    !(await client.models.Share.get({ id: share.id })).data,
  );
  check(
    'the therapist cannot read the child row directly',
    !(await client.models.Child.get({ id: child.id })).data,
  );
  const edit = await client.models.Child.update({ id: child.id, name: 'changed' });
  check('the therapist cannot change the child', !edit.data);

  await signInAs(stranger);
  check('a stranger sees nothing', (await shared<Listed>()).length === 0);
  check(
    'a stranger with the share id gets NOT_FOUND',
    (await shared<Bundle>(share.id)).error === 'NOT_FOUND',
  );
  // A share made by someone who does not own the child must not work.
  const forged = must(
    await client.models.Share.create({
      childId: child.id,
      therapistEmail: stranger,
      expiresAt: days(90),
      active: true,
    }),
  );
  forgedId = forged.id;
  check(
    "sharing someone else's child does nothing",
    (await shared<Bundle>(forged.id)).error === 'NOT_FOUND',
  );

  await signInAs(parent);
  must(await client.models.Share.update({ id: share.id, active: false }));
  const expired = must(
    await client.models.Share.create({
      childId: child.id,
      therapistEmail: therapist,
      expiresAt: days(-1),
      active: true,
    }),
  );
  cleanup.push(() => client.models.Share.delete({ id: expired.id }));

  await signInAs(therapist);
  check('after revoke the list is empty', (await shared<Listed>()).length === 0);
  check(
    'after revoke the board is NOT_FOUND',
    (await shared<Bundle>(share.id)).error === 'NOT_FOUND',
  );
  check('an expired share is NOT_FOUND', (await shared<Bundle>(expired.id)).error === 'NOT_FOUND');
} catch (e) {
  console.error(e);
  results.push(false);
} finally {
  if (forgedId) {
    await signInAs(stranger).catch(() => undefined);
    await client.models.Share.delete({ id: forgedId }).catch(() => undefined);
  }
  await signInAs(parent).catch(() => undefined);
  for (const step of cleanup.reverse()) await step().catch(() => undefined);
  await signOut().catch(() => undefined);
  for (const email of [parent, therapist, stranger])
    await cognito
      .send(new AdminDeleteUserCommand({ UserPoolId: poolId, Username: email }))
      .catch(() => undefined);
}

const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} check(s) FAILED` : `All ${results.length} share checks passed`);
process.exit(failed ? 1 : 0);
