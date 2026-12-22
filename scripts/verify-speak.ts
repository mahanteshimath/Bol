/**
 * Live check of the speakFallback function on a deployed backend (reads amplify_outputs.json).
 * Creates two throwaway users and a few cards, runs the function, then cleans up.
 *
 *   $env:AWS_PROFILE='hackathon'; npx tsx scripts/verify-speak.ts
 *
 * Your AWS profile is only used for the admin calls and the quota table.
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
import {
  DeleteObjectCommand,
  GetObjectCommand,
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
const ddb = new DynamoDBClient({ region });

const password = `Bol-${randomUUID()}-aA1!`;
const [emailA, emailB] = ['a', 'b'].map((x) => `bol-speak-${x}-${Date.now()}@example.com`);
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

const speak = async (cardId: string) => {
  const res = await client.mutations.speakFallback({ cardId });
  if (!res.data) throw new Error(JSON.stringify(res.errors));
  return res.data;
};
const isMp3 = (b: Buffer) =>
  b.length > 2000 &&
  (b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));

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
  const card = async (language: 'hi' | 'kn', label: string, labelLocal: string) => {
    const c = (
      await client.models.Card.create({
        childId: randomUUID(),
        boardId: randomUUID(),
        label,
        labelLocal,
        language,
        category: 'things',
        imageKey: 'builtin:test',
        audioSource: 'none',
        gridRow: 1,
        gridCol: 0,
        isCore: false,
      })
    ).data!;
    cleanup.push(() => client.models.Card.delete({ id: c.id }));
    return c;
  };
  const hindi = await card('hi', 'water', 'पानी');
  const kannada = await card('kn', 'water', 'ನೀರು');
  const quotaKey = `polly#${a.sub}::${a.username}#${new Date().toISOString().slice(0, 10)}`;
  cleanup.push(() =>
    ddb.send(new DeleteItemCommand({ TableName: quotaTable, Key: { id: { S: quotaKey } } })),
  );

  const h = await speak(hindi.id);
  const hAudio = Buffer.from(h.audio ?? '', 'base64');
  console.log(`      hindi: ${hAudio.length} bytes, spoken ${h.spoken}`);
  check(
    'Hindi card: MP3 spoken in Hindi, no recording needed',
    !h.error && isMp3(hAudio) && h.spoken === 'hi' && h.needsRecording === false,
  );

  const k = await speak(kannada.id);
  const kAudio = Buffer.from(k.audio ?? '', 'base64');
  console.log(`      kannada: ${kAudio.length} bytes, spoken ${k.spoken}`);
  check(
    'Kannada card: English word, parent asked to record',
    !k.error && isMp3(kAudio) && k.spoken === 'en' && k.needsRecording === true,
  );

  // What the browser does next: save the MP3 in the parent's own folder.
  const Key = `media/${a.identityId}/audio/${hindi.id}-polly.mp3`;
  await a.s3.send(new PutObjectCommand({ Bucket, Key, Body: hAudio, ContentType: 'audio/mpeg' }));
  cleanup.push(() => a.s3.send(new DeleteObjectCommand({ Bucket, Key })));
  const back = await a.s3.send(new GetObjectCommand({ Bucket, Key }));
  check(
    'MP3 saves to media/{identityId}/audio/{cardId}-polly.mp3 and reads back',
    (await back.Body!.transformToByteArray()).length === hAudio.length,
  );

  check('unknown card is NOT_FOUND', (await speak(randomUUID())).error === 'NOT_FOUND');
  await signInAs(emailB);
  check("B cannot make A's card speak", (await speak(hindi.id)).error === 'NOT_FOUND');

  await signInAs(emailA);
  await ddb.send(
    new UpdateItemCommand({
      TableName: quotaTable,
      Key: { id: { S: quotaKey } },
      UpdateExpression: 'SET #c = :n',
      ExpressionAttributeNames: { '#c': 'count' },
      ExpressionAttributeValues: { ':n': { N: '299' } },
    }),
  );
  check('300th call of the day works', !(await speak(hindi.id)).error);
  check('301st call is QUOTA_EXCEEDED', (await speak(hindi.id)).error === 'QUOTA_EXCEEDED');
  const count = (
    await ddb.send(new GetItemCommand({ TableName: quotaTable, Key: { id: { S: quotaKey } } }))
  ).Item?.count?.N;
  check(`a rejected call does not raise the count (${count})`, count === '300');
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
console.log(
  failed ? `${failed} check(s) FAILED` : `All ${results.length} speakFallback checks passed`,
);
process.exit(failed ? 1 : 0);
