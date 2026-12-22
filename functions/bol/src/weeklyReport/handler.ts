import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import {
  addDays,
  toSaved,
  unusedCardIds,
  weekStats,
  type Day,
  type SavedStats,
} from '../../../../src/lib/stats';
import { parseTaps } from '../../../../src/lib/usage';
import { NOVA_MODEL_ID } from '../makeCards/config';
import { render } from '../makeCards/prompt';
import { adjustQuota, db, must, UUID } from '../shared/backend';
import { checkNote, promptStats } from './note';
import { SYSTEM, USER } from './prompt';

type Child = { id: string; owner: string; name?: string; age?: number | null };
type CardRow = {
  id: string;
  label?: string;
  labelLocal?: string;
  isCore?: boolean;
  hidden?: boolean | null;
  createdAt?: string;
};
// `taps` is jsonb, so it arrives as an object.
type UsageRow = {
  date: string;
  taps?: unknown;
  sentences?: number | null;
  maxSentenceLength?: number | null;
};
type Args = { childId: string; endDate: string };
type Result = { error?: string; reportId?: string };

const bedrock = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION });
const MAX_NOW_PER_DAY = 3;
const AT_ONCE = 5;

/** Nova writes the note; every reply is checked against the prompt's own rules before it is kept. */
async function coachNote(child: Child, week: SavedStats, previous: SavedStats) {
  const vars = {
    childName: (child.name ?? 'your child').trim().split(/\s+/)[0].slice(0, 40),
    age: child.age == null ? 'unknown' : String(child.age),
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
    db()
      .from('usage_days')
      .select('date, taps, sentences, maxSentenceLength')
      .eq('childId', child.id)
      .eq('owner', child.owner)
      .then((r) => must(r) as UsageRow[]),
    db()
      .from('cards')
      .select('id, label, labelLocal, isCore, hidden, createdAt')
      .eq('childId', child.id)
      .eq('owner', child.owner)
      .then((r) => must(r) as CardRow[]),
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
    cards.map((c) => [c.id, { label: c.label ?? 'a card', labelLocal: c.labelLocal ?? undefined }]),
  );
  const candidates = cards
    .filter((c) => !c.isCore && !c.hidden)
    .map((c) => ({ id: c.id, createdAt: c.createdAt ?? endDate }));
  const saved = toSaved(thisWeek, lastWeek.total, words, unusedCardIds(days, candidates, endDate));
  const note =
    thisWeek.total > 0 ? await coachNote(child, saved, toSaved(lastWeek, 0, words, [])) : '';

  // One report per child and week: running it again replaces it.
  const row = must(
    await db()
      .from('reports')
      .upsert(
        {
          owner: child.owner,
          childId: child.id,
          weekStart: start,
          stats: saved,
          coachNote: note || null,
        },
        { onConflict: 'childId,weekStart' },
      )
      .select('id')
      .single(),
  ) as { id: string };
  console.log(
    JSON.stringify({
      event: 'weeklyReport',
      total: saved.total,
      newWords: saved.newWords,
      note: !!note,
    }),
  );
  return row.id;
}

/** Sunday evening, every child's own week. India time, because that is where the first families are. */
export async function runForEveryChild() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  // ponytail: one request, five children at a time (about 3 s each), all children read at once. Fine up to a few hundred families; past that, page and fan out through a queue.
  const children = must(await db().from('children').select('id, owner, name, age')) as Child[];
  let made = 0;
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
  // Housekeeping the DynamoDB TTL used to do: old quota days and unused Alexa link codes.
  const weekAgo = addDays(new Date().toISOString().slice(0, 10), -7);
  must(await db().from('ai_quota').delete().lt('day', weekAgo));
  must(await db().from('oauth_codes').delete().lt('expiresAt', new Date().toISOString()));
  console.log(JSON.stringify({ event: 'weeklyReportRun', date: today, reports: made }));
  return made;
}

/** POST /api/report, "Generate report now": the caller's own child, 3 a day. */
export async function generateNow(uid: string, args: Partial<Args>): Promise<Result> {
  const { childId = '', endDate = '' } = args;
  // The date is the parent's own today; allow a day either side of ours for time zones.
  const near = [-1, 0, 1].map((n) => addDays(new Date().toISOString().slice(0, 10), n));
  if (!UUID.test(childId) || !near.includes(endDate)) return { error: 'BAD_REQUEST' };

  const child = must(
    await db()
      .from('children')
      .select('id, owner, name, age')
      .eq('id', childId)
      .eq('owner', uid)
      .maybeSingle(),
  ) as Child | null;
  if (!child) return { error: 'NOT_FOUND' };

  if (!(await adjustQuota(uid, 'report', 1, MAX_NOW_PER_DAY))) return { error: 'QUOTA_EXCEEDED' };
  try {
    return { reportId: await buildReport(child, endDate, false) };
  } catch (e) {
    console.error('generateReport failed', e);
    await adjustQuota(uid, 'report', -1, MAX_NOW_PER_DAY).catch(() => undefined);
    return { error: 'FAILED' };
  }
}
