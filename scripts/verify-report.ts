/**
 * Live check of the weekly report on a deployed backend (reads amplify_outputs.json). Creates two
 * throwaway users, seeds 7 days of usage, and checks "Generate report now" and the Sunday schedule.
 *
 *   $env:AWS_PROFILE='hackathon'; npx tsx scripts/verify-report.ts
 *
 * Your AWS profile is only used for the admin calls, the quota table and invoking the function.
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
import { DeleteItemCommand, DynamoDBClient, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient, paginateListFunctions } from '@aws-sdk/client-lambda';
import type { Schema } from '../amplify/data/resource';
import { checkNote } from '../amplify/functions/weeklyReport/note';
import { addDays, type SavedStats } from '../src/lib/stats';
import { localStamp } from '../src/lib/usage';

const outputs = JSON.parse(readFileSync('amplify_outputs.json', 'utf8'));
Amplify.configure(outputs);
const client = generateClient<Schema>();
const { aws_region: region, user_pool_id: poolId, user_pool_client_id: clientId } = outputs.auth;
const cognito = new CognitoIdentityProviderClient({ region });
const ddb = new DynamoDBClient({ region });
const lambda = new LambdaClient({ region });

/** The account is shared, so page through every function rather than trusting the first 50. */
async function findFunction(pattern: RegExp) {
  for await (const page of paginateListFunctions({ client: lambda }, {}))
    for (const f of page.Functions ?? [])
      if (pattern.test(f.FunctionName ?? '')) return f.FunctionName;
}

const password = `Bol-${randomUUID()}-aA1!`;
const [emailA, emailB] = ['a', 'b'].map((x) => `bol-report-${x}-${Date.now()}@example.com`);
const results: boolean[] = [];
const check = (name: string, pass: boolean) => {
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
};

async function signInAs(email: string) {
  await signOut();
  await signIn({ username: email, password });
  const { username } = await getCurrentUser();
  return { sub: (await fetchAuthSession()).userSub!, username };
}

const generate = async (childId: string, endDate: string) => {
  const res = await client.mutations.generateReport({ childId, endDate });
  if (!res.data) throw new Error(JSON.stringify(res.errors));
  return res.data.error ?? undefined;
};
const reportsOf = async (childId: string) =>
  (await client.models.Report.reportsByChild({ childId })).data;

const tables = (await ddb.send(new ListTablesCommand({}))).TableNames ?? [];
const quotaTable =
  process.env.AI_QUOTA_TABLE ?? tables.find((t) => /AiQuota/.test(t) && /sandbox/i.test(t));
if (!quotaTable) throw new Error('AiQuota table not found; set AI_QUOTA_TABLE');

const today = localStamp().date;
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
  const child = (
    await client.models.Child.create({ name: 'Reporty Test', age: 6, primaryLanguage: 'en' })
  ).data!;
  cleanup.push(() => client.models.Child.delete({ id: child.id }));
  const card = async (label: string) => {
    const c = (
      await client.models.Card.create({
        childId: child.id,
        boardId: randomUUID(),
        label,
        language: 'en',
        category: 'things',
        imageKey: 'builtin:test',
        audioSource: 'none',
        gridRow: 1,
        gridCol: 0,
        isCore: false,
      })
    ).data!;
    cleanup.push(() => client.models.Card.delete({ id: c.id }));
    return c.id;
  };
  const [water, want, tv] = [await card('water'), await card('I want'), await card('TV')];

  // Seven days ending today: water x3 at 08:00 and "I want" x2 at 13:00 every day; TV once, on the last day.
  for (let i = 0; i < 7; i++) {
    const taps: Record<string, Record<number, number>> = { [water]: { 8: 3 }, [want]: { 13: 2 } };
    if (i === 6) taps[tv] = { 19: 1 };
    const day = (
      await client.models.UsageDay.create({
        childId: child.id,
        date: addDays(today, i - 6),
        taps: JSON.stringify(taps),
        sentences: 1,
        maxSentenceLength: i === 4 ? 3 : 2,
      })
    ).data!;
    cleanup.push(() => client.models.UsageDay.delete({ id: day.id }));
  }
  const quotaKey = `report#${a.sub}::${a.username}#${new Date().toISOString().slice(0, 10)}`;
  cleanup.push(() =>
    ddb.send(new DeleteItemCommand({ TableName: quotaTable, Key: { id: { S: quotaKey } } })),
  );

  const t0 = Date.now();
  check('Generate now: no error', (await generate(child.id, today)) === undefined);
  console.log(`      generated in ${Date.now() - t0} ms`);
  const [report] = await reportsOf(child.id);
  cleanup.push(() => client.models.Report.delete({ id: report.id }));
  const s: SavedStats = JSON.parse(String(report.stats));
  console.log(`      stats: ${JSON.stringify({ ...s, daily: s.daily.map((d) => d.count) })}`);
  console.log(`      note: ${report.coachNote}`);

  check('week runs from 6 days ago to today', s.start === addDays(today, -6) && s.end === today);
  check(
    'total is 36 and the days are 5,5,5,5,5,5,6',
    s.total === 36 && s.daily.map((d) => d.count).join() === '5,5,5,5,5,5,6',
  );
  check(
    '3 different words, all new, 7 sentences, longest 3',
    s.uniqueWords === 3 && s.newWords === 3 && s.sentences === 7 && s.longestSentence === 3,
  );
  check(
    'top words are water 21, I want 14, TV 1',
    s.topWords.map((w) => `${w.label} ${w.count}`).join() === 'water 21,I want 14,TV 1',
  );
  check(
    'time of day is 21 morning, 14 afternoon, 1 evening',
    s.timeOfDay.morning === 21 && s.timeOfDay.afternoon === 14 && s.timeOfDay.evening === 1,
  );
  check('no previous week', s.previousTotal === 0);
  check(
    'the note keeps the prompt rules (3 sentences, under 70 words, no clinical words)',
    !!report.coachNote && checkNote(report.coachNote) === report.coachNote,
  );
  check("the note uses the child's first name", /Reporty/.test(report.coachNote ?? ''));
  check(
    'the report row belongs to the parent (owner can read it)',
    report.owner?.startsWith(a.sub) === true,
  );

  check(
    'a date far from today is BAD_REQUEST',
    (await generate(child.id, '2020-01-01')) === 'BAD_REQUEST',
  );
  check(
    'running again replaces the report instead of adding one',
    !(await generate(child.id, today)) && (await reportsOf(child.id)).length === 1,
  );
  check('the third call of the day works', !(await generate(child.id, today)));
  check(
    'the fourth call is QUOTA_EXCEEDED',
    (await generate(child.id, today)) === 'QUOTA_EXCEEDED',
  );

  await signInAs(emailB);
  check(
    "B cannot generate a report for A's child",
    (await generate(child.id, today)) === 'NOT_FOUND',
  );
  check("B cannot read A's reports", (await reportsOf(child.id)).length === 0);
  await signInAs(emailA);

  // The Sunday run, invoked directly with the shape of an EventBridge schedule event.
  const fn = await findFunction(/amplify-bol-.+sandb.+weeklyreport/i);
  if (!fn) throw new Error('weeklyReport function not found');
  const before = (await reportsOf(child.id))[0].updatedAt;
  const run = await lambda.send(
    new InvokeCommand({
      FunctionName: fn,
      Payload: Buffer.from(
        JSON.stringify({ source: 'aws.events', 'detail-type': 'Scheduled Event' }),
      ),
    }),
  );
  const after = await reportsOf(child.id);
  check('the Sunday run completes without an error', !run.FunctionError);
  check(
    'the Sunday run refreshed the report and made no duplicate',
    after.length === 1 && after[0].updatedAt > before,
  );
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
console.log(failed ? `${failed} check(s) FAILED` : `All ${results.length} report checks passed`);
process.exit(failed ? 1 : 0);
