import { useEffect, useState } from 'react';
import { ErrorState, Loading } from '../../components/States';
import { listChildren, updateChild, type Child } from '../../lib/api';
import { db } from '../../lib/db';

export default function Settings() {
  const [children, setChildren] = useState<Child[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    listChildren().then(setChildren, (e: Error) => setError(e.message));
  }, [attempt]);

  async function setGlow(child: Child, glow: boolean) {
    setError('');
    const set = (g: boolean) => {
      setChildren((list) => list?.map((c) => (c.id === child.id ? { ...c, glow: g } : c)));
      // The board on this device shows its saved copy first, so change that too and it takes effect now.
      void db.boards.update(child.id, { 'child.glow': g });
    };
    set(glow); // Show the change at once; put it back if it can't be saved.
    try {
      await updateChild({ id: child.id, glow });
    } catch (e) {
      set(!glow);
      setError((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      {error && children && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">
          {error}
        </p>
      )}
      {error && !children ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError('');
            setAttempt((n) => n + 1);
          }}
        />
      ) : !children ? (
        <Loading label="Loading…" />
      ) : (
        <section aria-labelledby="glow" className="space-y-3 rounded-2xl bg-white p-6 shadow-sm">
          <h2 id="glow" className="text-xl font-semibold">
            Glow
          </h2>
          <p className="text-slate-700">
            On the board, the three cards your child taps most at this time of day, over the last 14
            days, get a soft glow. Cards never move: only their edge lights up.
          </p>
          {children.length === 0 && (
            <p className="text-slate-700">Add your child on the home page first.</p>
          )}
          {children.map((c) => (
            <label key={c.id} className="flex min-h-12 items-center gap-3 text-lg">
              <input
                type="checkbox"
                checked={c.glow !== false}
                onChange={(e) => void setGlow(c, e.target.checked)}
                className="h-7 w-7"
              />
              Glow on {c.name}&apos;s board
            </label>
          ))}
        </section>
      )}
    </div>
  );
}
