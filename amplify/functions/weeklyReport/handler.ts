import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  ScanCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import type { AppSyncResolverEvent, ScheduledEvent } from 'aws-lambda';
import {
  addDays,
  toSaved,
  unusedCardIds,
  weekStats,
  type Day,
  type SavedStats,
} from '../../../src/lib/stats';
import { parseTaps } from '../../../src/lib/usage';
import { NOVA_MODEL_ID } from '../makeCards/config';
import { render } from '../makeCards/prompt';
import { adjustQuota } from '../shared/quota';
import { checkNote, promptStats } from './note';
import { SYSTEM, USER } from './prompt';

type Key = Record<string, AttributeValue>;
type Child = { id: string; owner: string; name?: string; age?: number };
type CardRow = {
  id: string;
  label?: string;
  labelLocal?: string;
  isCore?: boolean;
  hidden?: boolean;
  createdAt?: string;
};
// AppSync keeps a JSON field as a DynamoDB map, so `taps` arrives as an object.
type UsageRow = { date: string; taps?: unknown; sentences?: number; maxSentenceLength?: number };
type Args = { childId: string; endDate: string };
type Result = { error?: string; reportId?: string };

const ddb = new DynamoDBClient({});
const bedrock = new BedrockRuntimeClient({});
const MAX_NOW_PER_DAY = 3;
const AT_ONCE = 5;

async function queryAll<T>(table: string | undefined, index: string, key: string, value: string) {
  const items: T[] = [];
  let start: Key | undefined;
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: table,
        IndexName: index,
        KeyConditionExpression: '#k = :v',
        ExpressionAttributeNames: { '#k': key },
        ExpressionAttributeValues: { ':v': { S: value } },
        ExclusiveStartKey: start,
      }),
    );
    items.push(...(page.Items ?? []).map((i) => unmarshall(i) as T));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}

/** Nova writes the note; every reply is checked against the prompt's own rules before it is kept. */
async function coachNote(child: Child, week: SavedStats, previous: SavedStats) {
  const vars = {
    childName: (child.name ?? 'your child').trim().split(/\s+/)[0].slice(0, 40),
    age: child.age === undefined ? 'unknown' : String(child.age),
    stats_json: JSON.stringify(promptStats(week)),
    prev_stats_json: JSON.stringify(promptStats(previous)),
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await bedrock.send(
      new ConverseCommand({
        modelId: NOVA_MODEL_ID,
        system: [{ text: SYSTEM }],
        messages: [{ role: 'user', content: [{ text: render(USER, vars) }] }],
        inferenceConfig: { maxTokens: 200, temperature: attempt ? 0.4 : 0.2 },
      }),
    );
    const note = checkNote(res.output?.message?.content?.[0]?.text ?? '');
    if (note) return note;
    console.warn('Coach note broke the prompt rules, attempt', attempt + 1);
  }
  return ''; // Better no note than one that breaks the rules.
}

/** Builds and saves one child's report for the 7 days ending `endDate`. Returns undefined if nothing happened that week and `skipEmpty`. */
async function buildReport(child: Child, endDate: string, skipEmpty: boolean) {
  const start = addDays(endDate, -6);
  const [usage, cards] = await Promise.all([
    queryAll<UsageRow>(process.env.USAGE_TABLE, 'usageDaysByChildIdAndDate', 'childId', child.id),
    queryAll<CardRow>(process.env.CARD_TABLE, 'cardsByChildId', 'childId', child.id),
  ]);
  const days: Day[] = usage.map((u) => ({
    date: u.date,
    taps: parseTaps(u.taps),
    sentences: u.sentences ?? 0,
    maxSentenceLength: u.maxSentenceLength ?? 0,
  }));

  const thisWeek = weekStats(days, start);
  if (skipEmpty && thisWeek.total === 0) return undefined;
  const lastWeek = weekStats(days, addDays(start, -7));
  const words = new Map(
    cards.map((c) => [c.id, { label: c.label ?? 'a card', labelLocal: c.labelLocal }]),
  );
  const candidates = cards
    .filter((c) => !c.isCore && !c.hidden)
    .map((c) => ({ id: c.id, createdAt: c.createdAt ?? endDate }));
  const saved = toSaved(thisWeek, lastWeek.total, words, unusedCardIds(days, candidates, endDate));
  const note =
    thisWeek.total > 0 ? await coachNote(child, saved, toSaved(lastWeek, 0, words, [])) : '';

  // One report per child and week: running it again replaces it.
  const id = `report-${child.id}-${start}`;
  const now = new Date().toISOString();
  await ddb.send(
    new PutItemCommand({
      TableName: process.env.REPORT_TABLE,
      // `stats` goes in as a map, the way AppSync itself stores a JSON field.
      Item: marshall(
        {
          id,
          __typename: 'Report',
          childId: child.id,
          weekStart: start,
          stats: saved,
          coachNote: note || undefined,
          owner: child.owner,
          createdAt: now,
          updatedAt: now,
        },
        { removeUndefinedValues: true },
      ),
    }),
  );
  console.log(
    JSON.stringify({
      event: 'weeklyReport',
      total: saved.total,
      newWords: saved.newWords,
      note: !!note,
    }),
  );
  return id;
}

/** Sunday evening, every child's own week. India time, because that is where the first families are. */
async function runForEveryChild() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  let made = 0;
  let start: Key | undefined;
  do {
    const page = await ddb.send(
      new ScanCommand({ TableName: process.env.CHILD_TABLE, ExclusiveStartKey: start }),
    );
    const children = (page.Items ?? []).map((c) => unmarshall(c) as Child).filter((c) => c.owner);
    // ponytail: one invocation, five children at a time (about 3 s each). Fine up to a few hundred families; past that, fan out through a queue.
    for (let i = 0; i < children.length; i += AT_ONCE)
      made += (
        await Promise.all(
          children.slice(i, i + AT_ONCE).map((c) =>
            buildReport(c, today, true).catch((e) => {
              console.error('weeklyReport failed for one child', e);
              return undefined;
            }),
          ),
        )
      ).filter(Boolean).length;
    start = page.LastEvaluatedKey;
  } while (start);
  console.log(JSON.stringify({ event: 'weeklyReportRun', date: today, reports: made }));
}

/** "Generate report now": the caller's own child, 3 a day. */
async function generateNow(event: AppSyncResolverEvent<Args>): Promise<Result> {
  const { childId, endDate } = event.arguments;
  const who = event.identity as { sub?: string; username?: string } | null;
  // The date is the parent's own today; allow a day either side of ours for time zones.
  const near = [-1, 0, 1].map((n) => addDays(new Date().toISOString().slice(0, 10), n));
  if (!who?.sub || !near.includes(endDate)) return { error: 'BAD_REQUEST' };
  const owner = `${who.sub}::${who.username}`;

  const { Item } = await ddb.send(
    new GetItemCommand({ TableName: process.env.CHILD_TABLE, Key: { id: { S: childId } } }),
  );
  const child = Item && (unmarshall(Item) as Child);
  if (!child || child.owner !== owner) return { error: 'NOT_FOUND' };

  const quotaKey = `report#${owner}#${new Date().toISOString().slice(0, 10)}`;
  if (!(await adjustQuota(quotaKey, 1, MAX_NOW_PER_DAY))) return { error: 'QUOTA_EXCEEDED' };
  try {
    return { reportId: await buildReport(child, endDate, false) };
  } catch (e) {
    console.error('generateReport failed', e);
    await adjustQuota(quotaKey, -1, MAX_NOW_PER_DAY).catch(() => undefined);
    return { error: 'FAILED' };
  }
}

export const handler = async (event: AppSyncResolverEvent<Args> | ScheduledEvent) => {
  if ('arguments' in event) return generateNow(event);
  await runForEveryChild();
};
