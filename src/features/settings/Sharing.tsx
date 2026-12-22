import { useEffect, useState, type FormEvent } from 'react';
import { ErrorState, Loading } from '../../components/States';
import { createShare, listShares, revokeShare, type Child, type Share } from '../../lib/api';

const until = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Invite a therapist by email (read-only, 90 days), see who can look, and stop sharing. */
export function Sharing({ child }: { child: Child }) {
  const [shares, setShares] = useState<Share[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listShares(child.id).then(setShares, (e: Error) => setError(e.message));
  }, [child.id, attempt]);

  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError('');
    try {
      const share = await createShare(child.id, String(new FormData(form).get('email')));
      setShares((s) => [...(s ?? []), share]);
      form.reset();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(share: Share) {
    setError('');
    try {
      const saved = await revokeShare(share.id);
      setShares((s) => s?.map((x) => (x.id === saved.id ? saved : x)));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const now = new Date().toISOString();
  const open = (shares ?? []).filter((s) => s.active && s.expiresAt > now);
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Share with a therapist</h3>
      <p className="text-slate-700">
        They sign in to Bol with this email address and can see {child.name}&apos;s board and latest
        weekly report for 90 days. They cannot change anything. You can stop sharing at any time.
      </p>
      <form onSubmit={invite} className="flex flex-wrap items-end gap-3">
        <label className="block flex-1 font-medium">
          Therapist&apos;s email
          <input
            name="email"
            type="email"
            required
            autoComplete="off"
            className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-lg"
          />
        </label>
        <button
          disabled={busy || !shares}
          className="min-h-12 rounded-xl bg-slate-900 px-5 text-lg font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Sharing…' : 'Share'}
        </button>
      </form>
      {error && (
        <ErrorState
          message={error}
          onRetry={
            shares
              ? undefined
              : () => {
                  setError('');
                  setAttempt((n) => n + 1);
                }
          }
        />
      )}
      {!shares && !error && <Loading label="Loading who can see this board…" />}
      {shares && (
        <ul className="space-y-2" aria-label={`People who can see ${child.name}'s board`}>
          {open.length === 0 && <li className="text-slate-700">Not shared with anyone.</li>}
          {open.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-3 py-2"
            >
              <span className="mr-auto break-all">
                {s.therapistEmail}
                <span className="block text-sm text-slate-600">until {until(s.expiresAt)}</span>
              </span>
              <button
                type="button"
                onClick={() => void revoke(s)}
                aria-label={`Stop sharing with ${s.therapistEmail}`}
                className="min-h-12 rounded-xl px-4 font-semibold text-red-800 ring-2 ring-red-200"
              >
                Stop sharing
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
