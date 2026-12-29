import { useState } from 'react';
import { percentChange } from '../../lib/stats';
import { canShare, shareReport, whatsAppLink } from './share';
import { WhatsAppIcon } from './WhatsAppIcon';

export type ReportData = {
  childName: string;
  /** For example "6–12 Jan". */
  period?: string;
  total: number;
  previousTotal?: number;
  newWords: number;
  uniqueWords: number;
  sentences: number;
  longestSentence: number;
  daily: { day: string; count: number }[];
  timeOfDay: { part: string; count: number }[];
  topWords: { label: string; labelLocal?: string; count: number }[];
  /** Cards nobody tapped in 14 days: a suggestion to look at them, never moved automatically. */
  unused?: string[];
  coachNote: string;
  /** A therapist's link to this board, if there is one. Added to the shared summary. */
  shareLink?: string;
};

/** Plain CSS columns: no chart library to ship, and every value is printed, so it reads without colour. */
function Columns({ label, items }: { label: string; items: { name: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ol aria-label={label} className="flex h-44 items-stretch gap-2">
      {items.map((i) => (
        <li key={i.name} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <span className="text-sm font-bold">{i.count}</span>
          <span className="flex w-full flex-1 items-end">
            <span
              className="w-full rounded-t-md bg-emerald-700 print:bg-slate-700"
              style={{ height: `${(i.count / max) * 100}%` }}
            />
          </span>
          <span className="w-full truncate text-center text-sm text-slate-700">{i.name}</span>
        </li>
      ))}
    </ol>
  );
}

function Big({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 text-center shadow-sm">
      <p className="text-4xl font-bold">{value}</p>
      <p className="text-slate-700">{label}</p>
    </div>
  );
}

/** One week for one child: the numbers, two charts and the coach note. */
export function ReportView({
  data,
  noteIsExample,
  allowShare = true,
}: {
  data: ReportData;
  noteIsExample?: boolean;
  /** Off for therapists: passing a family's report on is the family's choice. */
  allowShare?: boolean;
}) {
  const change = percentChange(data.total, data.previousTotal ?? 0);
  const [shareFailed, setShareFailed] = useState(false);

  async function share() {
    setShareFailed(false);
    if (!(await shareReport(data))) setShareFailed(true);
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-bold">
          This week {data.childName} communicated {data.total} times
        </h2>
        {data.period && <p className="text-slate-700">{data.period}</p>}
        {data.previousTotal ? (
          <p className="text-slate-700">
            Last week: {data.previousTotal}
            {change ? ` (${change > 0 ? '+' : ''}${change}%)` : ''}
          </p>
        ) : null}
      </header>

      <div className="grid grid-cols-3 gap-3">
        <Big value={data.newWords} label="new words" />
        <Big value={data.longestSentence} label="longest sentence" />
        <Big value={data.sentences} label="sentences of 2+" />
      </div>

      <section aria-labelledby="daily" className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 id="daily" className="mb-2 text-lg font-semibold">
          Each day
        </h3>
        <Columns
          label="Communications each day"
          items={data.daily.map((d) => ({ name: d.day, count: d.count }))}
        />
      </section>

      <section aria-labelledby="tod" className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 id="tod" className="mb-2 text-lg font-semibold">
          Time of day
        </h3>
        <Columns
          label="Communications by time of day"
          items={data.timeOfDay.map((t) => ({ name: t.part, count: t.count }))}
        />
      </section>

      <section aria-labelledby="top" className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 id="top" className="mb-2 text-lg font-semibold">
          Favourite words ({data.uniqueWords} different words used)
        </h3>
        <ol className="space-y-1">
          {data.topWords.map((w, i) => (
            <li key={w.label} className="flex justify-between gap-3 text-lg">
              <span>
                {i + 1}. {w.labelLocal ? `${w.labelLocal} · ` : ''}
                {w.label}
              </span>
              <span className="font-bold">{w.count}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="note" className="rounded-2xl bg-emerald-50 p-4">
        <h3 id="note" className="text-lg font-semibold">
          A note for you
        </h3>
        <p className="mt-1 text-lg">
          {data.coachNote ||
            (data.total === 0
              ? 'Nothing was tapped in these 7 days. Open the board, tap a few cards, and make a new report.'
              : "We couldn't write a note for this week. The numbers above are still right.")}
        </p>
        {noteIsExample && (
          <p className="mt-2 text-sm text-slate-700">
            An example of the Sunday note. In your own board it is written for you by AI from their
            week.
          </p>
        )}
      </section>

      {!!data.unused?.length && (
        <section aria-labelledby="unused" className="rounded-2xl bg-white p-4 shadow-sm">
          <h3 id="unused" className="text-lg font-semibold">
            Cards to look at
          </h3>
          <p className="mt-1">
            Nobody has tapped {data.unused.join(', ')} in 14 days. You might swap them for something{' '}
            {data.childName} asks for. Bol never moves or hides a card by itself.
          </p>
        </section>
      )}

      <div className="flex flex-wrap gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-12 rounded-xl bg-slate-900 px-5 text-lg font-semibold text-white print:hidden"
        >
          Print or save as PDF
        </button>
        {allowShare && (
          <a
            href={whatsAppLink(data)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-green-800 px-5 text-lg font-semibold text-white print:hidden"
          >
            <WhatsAppIcon />
            Share on WhatsApp
          </a>
        )}
        {allowShare && canShare() && (
          <button
            type="button"
            onClick={() => void share()}
            className="min-h-12 rounded-xl px-5 text-lg font-semibold ring-2 ring-slate-300 print:hidden"
          >
            Share report
          </button>
        )}
      </div>
      {shareFailed && (
        <p role="alert" className="text-red-800 print:hidden">
          Sharing didn&apos;t work. You can still print or save as PDF.
        </p>
      )}
    </div>
  );
}
