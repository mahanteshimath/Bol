/**
 * Proves owner isolation on a deployed backend (reads amplify_outputs.json): user B must not
 * read, change or delete user A's rows or S3 files. Creates two throwaway users, removes them after.
 *
 *   $env:AWS_PROFILE='hackathon'; npx tsx scripts/verify-isolation.ts
 *
 * Your AWS profile is only used for the admin calls (confirm/delete test users).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Amplify } from 'aws-amplify';
import { fetchAuthSession, signIn, signOut } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import {
  AdminConfirmSignUpCommand,
  AdminDeleteUserCommand,
  CognitoIdentityProviderClient,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Schema } from '../amplify/data/resource';

const outputs = JSON.parse(readFileSync('amplify_outputs.json', 'utf8'));
Amplify.configure(outputs);
const client = generateClient<Schema>();
const { aws_region: region, user_pool_id: poolId, user_pool_client_id: clientId } = outputs.auth;
const Bucket: string = outputs.storage.bucket_name;
const cognito = new CognitoIdentityProviderClient({ region });

const password = `Bol-${randomUUID()}-aA1!`;
const [emailA, emailB] = ['a', 'b'].map((x) => `bol-isolation-${x}-${Date.now()}@example.com`);
const results: boolean[] = [];

function check(name: string, pass: boolean) {
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
}

async function signInAs(email: string) {
  await signOut();
  await signIn({ username: email, password });
  const s = await fetchAuthSession();
  return { identityId: s.identityId!, s3: new S3Client({ region, credentials: s.credentials! }) };
}

function must<T>(r: { data: T | null; errors?: unknown }): T {
  if (!r.data) throw new Error(JSON.stringify(r.errors));
  return r.data;
}
const ok = (p: Promise<unknown>) =>
  p.then(
    () => true,
    () => false,
  );
const accessDenied = (p: Promise<unknown>) =>
  p.then(
    () => false,
    (e: Error) => /AccessDenied|Forbidden/i.test(e.name),
  );

try {
  for (const email of [emailA, emailB]) {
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

  const a = await signInAs(emailA);
  const child = must(
    await client.models.Child.create({ name: 'Isolation A', primaryLanguage: 'en' }),
  );
  const card = must(
    await client.models.Card.create({
      childId: child.id,
      boardId: randomUUID(),
      label: 'cup',
      language: 'en',
      category: 'things',
      imageKey: 'builtin:more',
      audioSource: 'none',
      gridRow: 0,
      gridCol: 0,
      isCore: false,
    }),
  );
  const Key = `media/${a.identityId}/isolation.txt`;
  await a.s3.send(new PutObjectCommand({ Bucket, Key, Body: 'private' }));
  check('A can read own child', !!(await client.models.Child.get({ id: child.id })).data);
  check('A can read own S3 file', await ok(a.s3.send(new GetObjectCommand({ Bucket, Key }))));

  const b = await signInAs(emailB);
  check(
    "B's list() does not include A's child",
    !(await client.models.Child.list()).data.some((c) => c.id === child.id),
  );
  check("B cannot get A's child", !(await client.models.Child.get({ id: child.id })).data);
  check(
    "B's cardsByChild(A's child) is empty",
    (await client.models.Card.cardsByChild({ childId: child.id })).data.length === 0,
  );
  const upd = await client.models.Child.update({ id: child.id, name: 'changed by B' });
  check("B cannot update A's child", !upd.data && !!upd.errors?.length);
  const del = await client.models.Card.delete({ id: card.id });
  check("B cannot delete A's card", !del.data && !!del.errors?.length);
  check(
    "B cannot read A's S3 file",
    await accessDenied(b.s3.send(new GetObjectCommand({ Bucket, Key }))),
  );
  check(
    "B cannot list A's S3 folder",
    await accessDenied(
      b.s3.send(new ListObjectsV2Command({ Bucket, Prefix: `media/${a.identityId}/` })),
    ),
  );
  check(
    "B cannot overwrite A's S3 file",
    await accessDenied(b.s3.send(new PutObjectCommand({ Bucket, Key, Body: 'x' }))),
  );

  await signInAs(emailA);
  const after = await client.models.Child.get({ id: child.id });
  check(
    "A's data is unchanged",
    after.data?.name === 'Isolation A' && !!(await client.models.Card.get({ id: card.id })).data,
  );
  await client.models.Card.delete({ id: card.id });
  await client.models.Child.delete({ id: child.id });
  await a.s3.send(new DeleteObjectCommand({ Bucket, Key }));
} catch (e) {
  console.error(e);
  results.push(false);
} finally {
  await signOut().catch(() => {});
  for (const email of [emailA, emailB])
    await cognito
      .send(new AdminDeleteUserCommand({ UserPoolId: poolId, Username: email }))
      .catch(() => {});
}

const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} check(s) FAILED` : `All ${results.length} isolation checks passed`);
process.exit(failed ? 1 : 0);
