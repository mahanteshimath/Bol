/**
 * Live check of the weekly report on a Gen 3 backend. Creates two throwaway users, seeds 7 days of
 * usage, and checks "Generate report now" and the Sunday run (the endpoint the EventBridge bridge
 * calls; needs BRIDGE_SECRET). See scripts/lib.ts.
 *
 *   npx tsx scripts/verify-report.ts
 */
import { checkNote } from '../functions/bol/src/weeklyReport/note';
import { addDays, type SavedStats } from '../src/lib/stats';
import { localStamp } from '../src/lib/usage';
import {
  API,
  check,
  fail,
  finish,
  makeUser,
  must,
  removeUsers,
  seedChild,
  type TestUser,
} from './lib';

type Row = {
  id: string;
  owner: string;
  stats: SavedStats;
  coachNote: string | null;
  updatedAt: string;
};
const generate = async (u: TestUser, childId: string, endDate: string) =>
  (await u.api<{ error?: string }>('/report', { childId, endDate })).error;
const reportsOf = async (u: TestUser, childId: string) =>
  (must(await u.from('reports').select().eq('childId', childId)) as Row[]) ?? [];

const today = localStamp().date;
try {
  const a = await makeUser('report-a');
  const b = await makeUser('report-b');
  const { childId, card } = await seedChild(a, 'Reporty Test');
  const [water, want, tv] = [
    await card({ label: 'water' }),
    await card({ label: 'I want' }),
    await card({ label: 'TV' }),
  ];

  // Seven days ending today: water x3 at 08:00 and "I want" x2 at 13:00 every day; TV once, on the last day.
  for (let i = 0; i < 7; i++) {
    const taps: Record<string, Record<number, number>> = { [water]: { 8: 3 }, [want]: { 13: 2 } };
    if (i === 6) taps[tv] = { 19: 1 };
    must(
      await a.from('usage_days').insert({
        childId,
        date: addDays(today, i - 6),
        taps,
        sentences: 1,
        maxSentenceLength: i === 4 ? 3 : 2,
      }),
    );
  }

  const t0 = Date.now();
  check('Generate now: no error', (await generate(a, childId, today)) === undefined);
  console.log(`      generated in ${Date.now() - t0} ms`);
  const [report] = await reportsOf(a, childId);
  const s = report.stats;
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
  check('the report row belongs to the parent', report.owner === a.id);

  check(
    'a date far from today is BAD_REQUEST',
    (await generate(a, childId, '2020-01-01')) === 'BAD_REQUEST',
  );
  check(
    'running again replaces the report instead of adding one',
    !(await generate(a, childId, today)) && (await reportsOf(a, childId)).length === 1,
  );
  check('the third call of the day works', !(await generate(a, childId, today)));
  check(
    'the fourth call is QUOTA_EXCEEDED',
    (await generate(a, childId, today)) === 'QUOTA_EXCEEDED',
  );

  check(
    "B cannot generate a report for A's child",
    (await generate(b, childId, today)) === 'NOT_FOUND',
  );
  check("B cannot read A's reports", (await reportsOf(b, childId)).length === 0);

  // The Sunday run, exactly as the EventBridge bridge calls it.
  const before = (await reportsOf(a, childId))[0].updatedAt;
  const weekly = (secret: string) =>
    fetch(`${API}/cron/weekly`, { method: 'POST', headers: { 'x-bol-bridge': secret } });
  check(
    'the Sunday endpoint refuses a wrong secret',
    (await weekly('wrong-'.repeat(8))).status === 403,
  );
  const run = await weekly(process.env.BRIDGE_SECRET ?? '');
  const after = await reportsOf(a, childId);
  check('the Sunday run completes without an error', run.ok);
  check(
    'the Sunday run refreshed the report and made no duplicate',
    after.length === 1 && after[0].updatedAt > before,
  );
} catch (e) {
  fail(e);
} finally {
  await removeUsers();
}
finish('report');
