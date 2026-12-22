import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/States';
import { createChild, listChildren, loadBoard, type Card, type Child } from '../../lib/api';
import { CATEGORY_COLORS, coreIcon, LANGUAGES, type Category, type Language } from '../../lib/grid';

const languageOptions = Object.entries(LANGUAGES) as [Language, string][];

export default function ParentHome() {
  const [children, setChildren] = useState<Child[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    listChildren().then(setChildren, (e: Error) => setError(e.message));
  }, [attempt]);
  const retry = () => {
    setError('');
    setChildren(null);
    setAttempt((n) => n + 1);
  };

  if (error) return <ErrorState message={error} onRetry={retry} />;
  if (!children) return <Loading />;

  const onCreated = (child: Child) => {
    setChildren([...children, child]);
    setAdding(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Your child&apos;s boards</h1>
      {children.length === 0 ? (
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-xl font-semibold">Add your child to get started</h2>
          <p className="mb-4 text-slate-600">
            We&apos;ll set up a board with 8 everyday core words in your home language.
          </p>
          <AddChildForm onCreated={onCreated} />
        </section>
      ) : (
        <>
          {children.map((c) => (
            <ChildSummary key={c.id} child={c} />
          ))}
          {adding ? (
            <section className="rounded-2xl bg-white p-6 shadow-sm">
              <AddChildForm onCreated={onCreated} onCancel={() => setAdding(false)} />
            </section>
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="min-h-12 rounded-xl border-2 border-slate-900 px-5 text-lg font-semibold"
            >
              Add another child
            </button>
          )}
        </>
      )}
    </div>
  );
}

function AddChildForm({
  onCreated,
  onCancel,
}: {
  onCreated: (c: Child) => void;
  onCancel?: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const age = Number(f.get('age'));
    setSaving(true);
    setError('');
    try {
      onCreated(
        await createChild({
          name: String(f.get('name')).trim(),
          age: age > 0 ? age : undefined,
          primaryLanguage: f.get('primaryLanguage') as Language,
          secondLanguage: (f.get('secondLanguage') as Language) || undefined,
        }),
      );
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  const field = 'mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-lg';
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block font-medium">
        Child&apos;s first name
        <input name="name" required maxLength={40} pattern=".*\S.*" className={field} />
      </label>
      <label className="block font-medium">
        Age (optional)
        <input name="age" type="number" min={1} max={18} inputMode="numeric" className={field} />
      </label>
      <label className="block font-medium">
        Home language
        <select name="primaryLanguage" defaultValue="kn" className={field}>
          {languageOptions.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="block font-medium">
        Second language (optional)
        <select name="secondLanguage" defaultValue="" className={field}>
          <option value="">None</option>
          {languageOptions.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          disabled={saving}
          className="min-h-12 rounded-xl bg-slate-900 px-6 text-lg font-semibold text-white disabled:opacity-60"
        >
          {saving ? 'Setting up the board…' : 'Create board'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="min-h-12 px-4 text-lg">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function ChildSummary({ child }: { child: Child }) {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    loadBoard(child).then(
      (b) => setCards(b.cards),
      (e: Error) => setError(e.message),
    );
  }, [child, attempt]);
  const retry = () => {
    setError('');
    setAttempt((n) => n + 1);
  };

  const core = (cards ?? []).filter((c) => c.isCore).sort((a, b) => a.gridCol - b.gridCol);
  return (
    <section className="rounded-2xl bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-xl font-semibold">{child.name}</h2>
        <span className="text-slate-600">
          {LANGUAGES[child.primaryLanguage as Language]}
          {child.secondLanguage && ` + ${LANGUAGES[child.secondLanguage as Language]}`}
        </span>
        <Link
          to={`/app/snap?child=${child.id}`}
          className="ml-auto rounded-xl bg-green-700 px-4 py-2 font-semibold text-white"
        >
          Snap a scene
        </Link>
        <Link
          to={`/app/edit?child=${child.id}`}
          className="rounded-xl px-4 py-2 font-semibold ring-2 ring-slate-300"
        >
          Edit cards
        </Link>
        <Link
          to={`/app/report?child=${child.id}`}
          className="rounded-xl px-4 py-2 font-semibold ring-2 ring-slate-300"
        >
          Weekly report
        </Link>
        <Link
          to={`/app/board?child=${child.id}`}
          className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white"
        >
          Open board
        </Link>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={retry} />
      ) : !cards ? (
        <Loading label="Loading board…" />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">
            Core words ({core.length}) · {cards.length - core.length} picture cards
          </p>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {core.map((c) => (
              <li
                key={c.id}
                className="flex flex-col items-center rounded-xl border-4 bg-white p-1 text-center"
                style={{ borderColor: CATEGORY_COLORS[c.category as Category] }}
              >
                <span aria-hidden className="text-2xl">
                  {coreIcon(c.imageKey)}
                </span>
                <span className="text-sm font-semibold leading-tight">{c.labelLocal}</span>
                <span className="text-xs text-slate-600">{c.label}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
