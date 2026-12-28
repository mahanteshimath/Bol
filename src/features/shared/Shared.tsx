import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/States';
import { sharedBoard, sharedWithMe, type SharedBoard, type SharedChild } from '../../lib/api';
import { voice } from '../../lib/voice';
import { BoardGrid } from '../board/BoardGrid';
import { ReportView } from '../report/ReportView';
import { toView } from '../report/toView';

const until = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** For therapists: the children parents have shared with this email address, read-only. */
export default function Shared() {
  const [params] = useSearchParams();
  const shareId = params.get('share');
  return shareId ? <SharedChildView key={shareId} shareId={shareId} /> : <SharedList />;
}

function SharedList() {
  const [items, setItems] = useState<SharedChild[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    sharedWithMe().then(setItems, (e: Error) => setError(e.message));
  }, [attempt]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Shared with you</h1>
      <p className="text-slate-700">
        Boards that caregivers have shared with the email address you signed in with. You can look
        and listen, not change anything.
      </p>
      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError('');
            setAttempt((n) => n + 1);
          }}
        />
      ) : !items ? (
        <Loading label="Looking for shared boards…" />
      ) : items.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-lg shadow-sm">
          Nothing has been shared with you yet. Ask the caregiver to share from their Settings page,
          using the email address you sign in with.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((s) => (
            <li key={s.shareId}>
              <Link
                to={`/app/shared?share=${s.shareId}`}
                className="flex min-h-12 flex-wrap items-baseline gap-x-3 rounded-2xl bg-white p-4 shadow-sm"
              >
                <span className="text-xl font-semibold underline">{s.childName}</span>
                <span className="text-slate-600">until {until(s.expiresAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SharedChildView({ shareId }: { shareId: string }) {
  const [data, setData] = useState<SharedBoard | null>(); // undefined: loading, null: not shared
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  // ponytail: photo links last 15 minutes; opening the page again fetches fresh ones.
  useEffect(() => {
    sharedBoard(shareId).then(
      (d) => setData(d ?? null),
      (e: Error) => setError(e.message),
    );
  }, [shareId, attempt]);

  const back = (
    <Link to="/app/shared" className="font-semibold underline">
      ← Shared with you
    </Link>
  );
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
  if (data === undefined) return <Loading label="Loading the board…" />;
  if (data === null)
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        {back}
        <h1 className="text-2xl font-bold">This board isn&apos;t shared with you</h1>
        <p className="text-lg">The caregiver may have stopped sharing, or the 90 days are over.</p>
      </div>
    );

  const report = data.report && toView(data.report, data.child.name);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {back}
      <div>
        <h1 className="text-2xl font-bold">{data.child.name}&apos;s board</h1>
        <p className="text-slate-700">
          Read-only, shared until {until(data.expiresAt)}. Tap a card to hear it.
        </p>
      </div>
      <BoardGrid
        cards={data.cards}
        columns={data.board.columns}
        rows={data.board.rows}
        images={data.urls}
        onTap={(c) => void voice.speak(c)}
      />
      {report ? (
        <ReportView data={report} allowShare={false} />
      ) : (
        <p className="rounded-2xl bg-white p-6 text-lg shadow-sm">No weekly report yet.</p>
      )}
    </div>
  );
}
