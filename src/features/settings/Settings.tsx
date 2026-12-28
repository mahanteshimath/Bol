import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChildFields } from '../../components/ChildFields';
import { ErrorState, Loading } from '../../components/States';
import { showWalkthrough } from '../../components/walkthroughState';
import {
  childInput,
  deleteAccount,
  deleteEverything,
  listChildren,
  loadBoard,
  saveProfile,
  updateBoard,
  updateChild,
  type Board,
  type Card,
  type Child,
} from '../../lib/api';
import { clearDevice, db } from '../../lib/db';
import { canResize, GRID_SIZES } from '../../lib/grid';
import { Access, Alexa } from './Access';
import { Sharing } from './Sharing';

const box = 'space-y-6 rounded-2xl bg-white p-6 shadow-sm';
const primary =
  'min-h-12 rounded-xl bg-slate-900 px-6 text-lg font-semibold text-white disabled:opacity-60';

export default function Settings() {
  const [children, setChildren] = useState<Child[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    listChildren().then(setChildren, (e: Error) => setError(e.message));
  }, [attempt]);
  const replace = (child: Child) =>
    setChildren((list) => list?.map((c) => (c.id === child.id ? child : c)));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError('');
            setAttempt((n) => n + 1);
          }}
        />
      ) : !children ? (
        <Loading label="Loading…" />
      ) : children.length === 0 ? (
        <p className="text-lg">
          Add the person you care for on the{' '}
          <Link to="/app" className="underline">
            home page
          </Link>{' '}
          first.
        </p>
      ) : (
        children.map((c) => (
          <section key={c.id} aria-labelledby={`child-${c.id}`} className={box}>
            <h2 id={`child-${c.id}`} className="text-xl font-semibold">
              {c.name}
            </h2>
            <Profile child={c} onSaved={replace} />
            <Glow child={c} onSaved={replace} />
            <Access child={c} onSaved={replace} />
            <GridSize child={c} />
            <Sharing child={c} />
          </section>
        ))
      )}
      <section aria-labelledby="alexa" className={box}>
        <h2 id="alexa" className="text-xl font-semibold">
          Alexa
        </h2>
        <Alexa />
      </section>
      <section aria-labelledby="tour" className={box}>
        <h2 id="tour" className="text-xl font-semibold">
          Quick tour
        </h2>
        <p className="text-slate-700">A one-minute walk through the main steps in Bol.</p>
        <button type="button" onClick={showWalkthrough} className="min-h-12 rounded-xl px-5 text-lg font-semibold ring-2 ring-slate-300">
          Show the tour
        </button>
      </section>
      <section aria-labelledby="privacy" className={box}>
        <h2 id="privacy" className="text-xl font-semibold">
          Privacy
        </h2>
        <p className="text-slate-700">
          What Bol keeps, where it lives and who can see it, in plain words:{' '}
          <Link to="/privacy" className="font-semibold underline">
            read the privacy page
          </Link>
          .
        </p>
      </section>
      <DeleteEverything />
    </div>
  );
}

function Profile({ child, onSaved }: { child: Child; onSaved: (c: Child) => void }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = childInput(new FormData(e.currentTarget));
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const updated = await saveProfile(child, input);
      // The board on this device shows its saved copy first: keep the name in step there too.
      void db.boards.update(child.id, { child: updated });
      onSaved(updated);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h3 className="text-lg font-semibold">Profile and languages</h3>
      <ChildFields child={child} />
      <p className="text-sm text-slate-600">
        A new home language renames the 8 core words. Your own cards keep the names you gave them.
      </p>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button disabled={saving} className={primary}>
          {saving ? 'Saving…' : 'Save profile'}
        </button>
        <span role="status" className="text-green-800">
          {saved && 'Saved'}
        </span>
      </div>
    </form>
  );
}

function Glow({ child, onSaved }: { child: Child; onSaved: (c: Child) => void }) {
  const [error, setError] = useState('');

  async function setGlow(glow: boolean) {
    setError('');
    const set = (g: boolean) => {
      onSaved({ ...child, glow: g });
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
    <div className="space-y-2">
      <h3 className="text-lg font-semibold">Glow</h3>
      <p className="text-slate-700">
        The three cards {child.name} taps most at this time of day, over the last 14 days, get a
        soft glow. Cards never move: only their edge lights up.
      </p>
      <label className="flex min-h-12 items-center gap-3 text-lg">
        <input
          type="checkbox"
          checked={child.glow !== false}
          onChange={(e) => void setGlow(e.target.checked)}
          className="h-7 w-7"
        />
        Glow on {child.name}&apos;s board
      </label>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

function GridSize({ child }: { child: Child }) {
  const [state, setState] = useState<{ board: Board; cards: Card[] }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    loadBoard(child).then(setState, (e: Error) => setError(e.message));
  }, [child, attempt]);

  async function choose(columns: number, rows: number) {
    if (!state) return;
    const before = state.board;
    setError('');
    setState({ ...state, board: { ...before, columns, rows } });
    try {
      await updateBoard({ id: before.id, columns, rows });
      void db.boards.update(child.id, { 'board.columns': columns, 'board.rows': rows });
    } catch (e) {
      setState((s) => s && { ...s, board: before });
      setError((e as Error).message);
    }
  }

  const blocked = state && GRID_SIZES.some((s) => !canResize(state.cards, s.columns, s.rows));
  return (
    <fieldset className="space-y-2">
      <legend className="text-lg font-semibold">Board size (columns × rows)</legend>
      {error && (
        <ErrorState
          message={error}
          onRetry={
            state
              ? undefined
              : () => {
                  setError('');
                  setAttempt((n) => n + 1);
                }
          }
        />
      )}
      {!state && !error && <Loading label="Loading the board…" />}
      {state && (
        <div className="flex flex-wrap gap-3">
          {GRID_SIZES.map(({ columns, rows }) => (
            <label
              key={columns}
              className="flex min-h-12 items-center gap-2 rounded-xl px-4 text-lg ring-2 ring-slate-300 has-[:disabled]:opacity-50"
            >
              <input
                type="radio"
                name={`size-${child.id}`}
                checked={state.board.columns === columns && state.board.rows === rows}
                disabled={!canResize(state.cards, columns, rows)}
                onChange={() => void choose(columns, rows)}
                className="h-6 w-6"
              />
              {columns} × {rows}
              {columns === 2 && ' (beginner, extra-large tiles)'}
            </label>
          ))}
        </div>
      )}
      {blocked && (
        <p className="text-sm text-slate-600">
          A size is switched off when some cards sit outside it: Bol never moves a card.
        </p>
      )}
    </fieldset>
  );
}

function DeleteEverything() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run() {
    setBusy(true);
    setError('');
    try {
      await deleteEverything();
      await clearDevice();
      await deleteAccount();
      // A full reload also drops anything still held in memory.
      window.location.replace('/?deleted=1');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="delete" className={`${box} ring-2 ring-red-200`}>
      <h2 id="delete" className="text-xl font-semibold text-red-900">
        Delete everything
      </h2>
      <p className="text-slate-700">
        This removes every person, board, card, photo, recording, report and share you made, the
        copy on this phone, and your Bol sign-in. It cannot be undone.
      </p>
      <label className="block font-medium">
        Type DELETE to confirm
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-lg"
        />
      </label>
      {error && (
        <p role="alert" className="text-red-800">
          {error} Press the button again to finish deleting.
        </p>
      )}
      <button
        type="button"
        onClick={() => void run()}
        disabled={typed.trim() !== 'DELETE' || busy}
        className="min-h-12 rounded-xl bg-red-800 px-6 text-lg font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Deleting…' : 'Delete everything'}
      </button>
    </section>
  );
}
