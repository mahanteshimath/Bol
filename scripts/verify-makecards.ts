/**
 * Live check of the makeCards function on a deployed backend (reads amplify_outputs.json).
 * Creates two throwaway users, runs the function against a real photo, then cleans up.
 *
 *   $env:AWS_PROFILE='hackathon'; npx tsx scripts/verify-makecards.ts path\to\scene.jpg
 *
 * The photo must be a JPEG. Your AWS profile is only used for the admin calls and the quota table.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Amplify } from 'aws-amplify';
import { fetchAuthSession, getCurrentUser, signIn, signOut } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import {
  AdminConfirmSignUpCommand,
  AdminDeleteUserCommand,
  CognitoIdentityProviderClient,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  DeleteItemCommand,
  DynamoDBClient,
  GetItemCommand,
  ListTablesCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Schema } from '../amplify/data/resource';

const outputs = JSON.parse(readFileSync('amplify_outputs.json', 'utf8'));
Amplify.configure(outputs);
const client = generateClient<Schema>();
const { aws_region: region, user_pool_id: poolId, user_pool_client_id: clientId } = outputs.auth;
const Bucket: string = outputs.storage.bucket_name;
const cognito = new CognitoIdentityProviderClient({ region });
const ddb = new DynamoDBClient({ region });
const photo = readFileSync(process.argv[2] ?? '');

const password = `Bol-${randomUUID()}-aA1!`;
const [emailA, emailB] = ['a', 'b'].map((x) => `bol-makecards-${x}-${Date.now()}@example.com`);
const results: boolean[] = [];
const check = (name: string, pass: boolean) => {
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
};

async function signInAs(email: string) {
  await signOut();
  await signIn({ username: email, password });
  const session = await fetchAuthSession();
  const { username } = await getCurrentUser();
  return {
    sub: session.userSub!,
    username,
    identityId: session.identityId!,
    s3: new S3Client({ region, credentials: session.credentials! }),
  };
}

async function upload(user: Awaited<ReturnType<typeof signInAs>>) {
  const Key = `media/${user.identityId}/scenes/${randomUUID()}.jpg`;
  // Same object the browser uploads: the owner's Cognito sub rides along as S3 metadata.
  await user.s3.send(
    new PutObjectCommand({
      Bucket,
      Key,
      Body: photo,
      ContentType: 'image/jpeg',
      Metadata: { owner: user.sub },
    }),
  );
  return Key;
}

const run = async (args: Schema['makeCards']['args']) => {
  const t = Date.now();
  const res = await client.mutations.makeCards(args);
  if (!res.data) throw new Error(JSON.stringify(res.errors));
  return { ...res.data, ms: Date.now() - t };
};

const tables = (await ddb.send(new ListTablesCommand({}))).TableNames ?? [];
const quotaTable =
  process.env.AI_QUOTA_TABLE ?? tables.find((t) => /AiQuota/.test(t) && /sandbox/i.test(t));
if (!quotaTable) throw new Error('AiQuota table not found; set AI_QUOTA_TABLE');

const cleanup: (() => Promise<unknown>)[] = [];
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
  const childA = (await client.models.Child.create({ name: 'Makecards A', primaryLanguage: 'kn' }))
    .data!;
  cleanup.push(() => client.models.Child.delete({ id: childA.id }));
  const keyA = await upload(a);
  cleanup.push(() => a.s3.send(new DeleteObjectCommand({ Bucket, Key: keyA })));
  const quotaKey = `${a.sub}::${a.username}#${new Date().toISOString().slice(0, 10)}`;
  cleanup.push(() =>
    ddb.send(new DeleteItemCommand({ TableName: quotaTable, Key: { id: { S: quotaKey } } })),
  );

  const scene = await run({ imageKey: keyA, mode: 'scene', childId: childA.id });
  console.log(
    `      scene: ${scene.cards.length} cards in ${scene.ms} ms${scene.error ? ` (error ${scene.error})` : ''}`,
  );
  for (const c of scene.cards) {
    const b = c!.box;
    console.log(
      `        ${c!.label.padEnd(14)} ${c!.labelLocal.padEnd(10)} ${c!.category.padEnd(7)} conf ${c!.confidence.toFixed(2)}  box ${[b.left, b.top, b.width, b.height].map((n) => n.toFixed(2)).join(' ')}`,
    );
  }
  check(
    'scene: 3-8 cards, no error',
    !scene.error && scene.cards.length >= 3 && scene.cards.length <= 8,
  );
  check(
    'scene: every card has a local-script word',
    scene.cards.every((c) => /\P{ASCII}/u.test(c!.labelLocal)),
  );
  check(
    'scene: boxes are inside the photo',
    scene.cards.every(
      (c) =>
        c!.box.left >= 0 &&
        c!.box.top >= 0 &&
        c!.box.left + c!.box.width <= 1.001 &&
        c!.box.top + c!.box.height <= 1.001,
    ),
  );
  check(`scene: under 15 s (${scene.ms} ms)`, scene.ms < 15000);

  const single = await run({ imageKey: keyA, mode: 'single', childId: childA.id });
  console.log(
    `      single: ${single.cards.map((c) => `${c!.label}/${c!.labelLocal}`).join(', ')} in ${single.ms} ms`,
  );
  check('single: exactly one card', !single.error && single.cards.length === 1);

  check(
    'bad key is rejected',
    (
      await run({
        imageKey: `media/${a.identityId}/images/x.jpg`,
        mode: 'scene',
        childId: childA.id,
      })
    ).error === 'BAD_REQUEST',
  );

  const b = await signInAs(emailB);
  const childB = (await client.models.Child.create({ name: 'Makecards B', primaryLanguage: 'hi' }))
    .data!;
  cleanup.unshift(async () => {
    await signInAs(emailB);
    await client.models.Child.delete({ id: childB.id });
  });
  const keyB = await upload(b);
  cleanup.push(() => b.s3.send(new DeleteObjectCommand({ Bucket, Key: keyB })));
  check(
    "B cannot use A's child",
    (await run({ imageKey: keyB, mode: 'scene', childId: childA.id })).error === 'NOT_FOUND',
  );
  check(
    "B cannot scan A's photo",
    (await run({ imageKey: keyA, mode: 'scene', childId: childB.id })).error === 'NOT_FOUND',
  );

  await signInAs(emailA);
  await ddb.send(
    new UpdateItemCommand({
      TableName: quotaTable,
      Key: { id: { S: quotaKey } },
      UpdateExpression: 'SET #c = :n',
      ExpressionAttributeNames: { '#c': 'count' },
      ExpressionAttributeValues: { ':n': { N: '29' } },
    }),
  );
  check(
    '30th call of the day still works',
    !(await run({ imageKey: keyA, mode: 'single', childId: childA.id })).error,
  );
  check(
    '31st call is QUOTA_EXCEEDED',
    (await run({ imageKey: keyA, mode: 'single', childId: childA.id })).error === 'QUOTA_EXCEEDED',
  );
  const count = (
    await ddb.send(new GetItemCommand({ TableName: quotaTable, Key: { id: { S: quotaKey } } }))
  ).Item?.count?.N;
  check(`a rejected call does not raise the count (${count})`, count === '30');
} catch (e) {
  console.error(e);
  results.push(false);
} finally {
  await signInAs(emailA).catch(() => undefined);
  for (const step of cleanup.reverse()) await step().catch(() => undefined);
  await signOut().catch(() => undefined);
  for (const email of [emailA, emailB])
    await cognito
      .send(new AdminDeleteUserCommand({ UserPoolId: poolId, Username: email }))
      .catch(() => undefined);
}

const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} check(s) FAILED` : `All ${results.length} makeCards checks passed`);
process.exit(failed ? 1 : 0);
