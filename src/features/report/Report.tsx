import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/States';
import {
  generateReport,
  latestReport,
  listChildren,
  type Child,
  type Report as SavedReport,
} from '../../lib/api';
import { LAST_CHILD } from '../../lib/db';
import { weekday, type SavedStats } from '../../lib/stats';
import { localStamp } from '../../lib/usage';
import { ReportView, type ReportData } from './ReportView';

const PROBLEM: Record<string, string> = {
  QUOTA_EXCEEDED: "You've made 3 reports today. You can make more tomorrow.",
  FAILED: "We couldn't make the report just now. Please try again in a moment.",
};

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** A saved Report row as the page shows it. Returns undefined if the stats can't be read. */
function toView(report: SavedReport, childName: string): ReportData | undefined {
  try {
    const s: SavedStats =
      typeof report.stats === 'string' ? JSON.parse(report.stats) : (report.stats as SavedStats);
    return {
      childName: childName.trim().split(/\s+/)[0],
      period: `${shortDate(s.start)} – ${shortDate(s.end)}`,
      total: s.total,
      previousTotal: s.previousTotal || undefined,
      newWords: s.newWords,
      uniqueWords: s.uniqueWords,
      sentences: s.sentences,
      longestSentence: s.longestSentence,
      daily: s.daily.map((d) => ({ day: weekday(d.date), count: d.count })),
      timeOfDay: [
        { part: 'Morning', count: s.timeOfDay.morning },
        { part: 'Afternoon', count: s.timeOfDay.afternoon },
        { part: 'Evening', count: s.timeOfDay.evening },
      ],
      topWords: s.topWords,
      unused: s.unused,
      coachNote: report.coachNote ?? '',
    };
  } catch {
    return undefined;
  }
}

/** The newest weekly report for one child, and a button to make one now. */
function ReportFor({ child }: { child: Child }) {
  const [report, setReport] = useState<SavedReport | null>(); // undefined: loading, null: none yet
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    latestReport(child.id).then(
      (r) => setReport(r ?? null),
      (e: Error) => setError(e.message),
    );
  }, [child.id, attempt]);

  async function makeNow() {
    setBusy(true);
    setError('');
    try {
      const res = await generateReport(child.id, localStamp().date);
      if (res.error) setError(PROBLEM[res.error] ?? PROBLEM.FAILED);
      else setReport((await latestReport(child.id)) ?? null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const view = report ? toView(report, child.name) : undefined;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <button
          type="button"
          onClick={() => void makeNow()}
          disabled={busy}
          className="min-h-12 rounded-xl bg-green-700 px-5 text-lg font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Making your report…' : 'Generate report now'}
        </button>
        <p className="text-slate-700">Every Sunday evening Bol makes one on its own.</p>
      </div>

      {error && (
        <div className="print:hidden">
          <ErrorState
            message={error}
            onRetry={
              report === undefined
                ? () => {
                    setError('');
                    setAttempt((n) => n + 1);
                  }
                : undefined
            }
          />
        </div>
      )}
      {report === undefined && !error && <Loading label="Looking for your report…" />}
      {report === null && (
        <p className="rounded-2xl bg-white p-6 text-lg shadow-sm">
          No report yet. Once {child.name} has used the board for a few days, make one here, or wait
          for Sunday evening.
        </p>
      )}
      {report && !view && (
        <ErrorState message="This report can't be shown. Make a new one with the button above." />
      )}
      {view && <ReportView data={view} />}
    </section>
  );
}

export default function Report() {
  const [params, setParams] = useSearchParams();
  const [children, setChildren] = useState<Child[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    listChildren().then(setChildren, (e: Error) => setError(e.message));
  }, [attempt]);

  if (error)
    return (
      <ErrorState
        message={error}
        onRetry={() => {
          setError('');
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (!children) return <Loading label="Loading…" />;
  if (!children.length)
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <h1 className="text-2xl font-bold">Weekly report</h1>
        <p className="text-lg">
          Add your child on the{' '}
          <Link to="/app" className="underline">
            home page
          </Link>{' '}
          first.
        </p>
      </div>
    );

  const wanted = params.get('child') ?? localStorage.getItem(LAST_CHILD);
  const child = children.find((c) => c.id === wanted) ?? children[0];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">Weekly report</h1>
        {children.length > 1 && (
          <label className="font-medium print:hidden">
            Child{' '}
            <select
              value={child.id}
              onChange={(e) => setParams({ child: e.target.value })}
              className="ml-1 min-h-12 rounded-xl border border-slate-300 px-3 text-lg"
            >
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ReportFor key={child.id} child={child} />
    </div>
  );
}
