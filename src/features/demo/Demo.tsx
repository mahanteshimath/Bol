import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/States';
import { freeCells } from '../../lib/grid';
import { voice } from '../../lib/voice';
import { loadDemo, type DemoCard, type DemoContext, type DemoData } from './data';
import { DEMO_LANGUAGES, isDemoLanguage, localize, wordFor, type DemoLanguage } from './words';

const TABS = [
  ['/demo', 'Board'],
  ['/demo/snap', 'Snap a scene'],
  ['/demo/report', 'Weekly report'],
] as const;

const pill =
  'inline-flex min-h-12 items-center rounded-xl px-4 text-lg font-semibold focus-visible:outline-4 focus-visible:outline-slate-900';

// Starts as soon as this module loads, alongside the board chunk; later visits and retries fetch again.
let first: Promise<DemoData> | undefined = loadDemo();

/**
 * The no-login demo. Everything it shows is a static file under /demo, so it never calls AWS;
 * what you tap is kept in memory only.
 */
export default function Demo() {
  const [data, setData] = useState<DemoData>();
  const [cards, setCards] = useState<DemoCard[]>([]);
  const [usage, setUsage] = useState({ taps: 0, sentences: 0 });
  const [params, setParams] = useSearchParams();
  const lang: DemoLanguage = isDemoLanguage(params.get('lang'))
    ? (params.get('lang') as DemoLanguage)
    : 'hi';
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const pending = first ?? loadDemo();
    first = undefined;
    pending
      .then(async (d) => {
        if (!live) return;
        setData(d);
        setCards(d.cards);
        // Decode every voice before the first tap, as the real board does.
        await Promise.all(
          Object.entries(d.audio).map(async ([id, path]) => {
            const res = await fetch(path).catch(() => undefined);
            if (res?.ok) await voice.load(id, await res.blob());
          }),
        );
      })
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [attempt]);

  const context: DemoContext | undefined = data && {
    ...data,
    // Hindi + English until a language button is tapped; the words are all in the page, so no request.
    cards: cards.map((c) => localize(c, lang)),
    scene: {
      ...data.scene,
      cards: data.scene.cards.map((c) => ({
        ...c,
        labelLocal: wordFor(c.id, c.labelLocal, lang) ?? '',
      })),
    },
    language: lang,
    usage,
    count: (what) =>
      setUsage((u) =>
        what === 'tap' ? { ...u, taps: u.taps + 1 } : { ...u, sentences: u.sentences + 1 },
      ),
    addScene: (picked) => {
      const have = new Set(cards.map((c) => c.id));
      const cells = freeCells(cards, data.grid.columns, data.grid.rows);
      const added = picked
        .filter((p) => !have.has(p.id))
        .slice(0, cells.length)
        .map((p, i) => ({
          id: p.id,
          label: p.label,
          // Always the Hindi word: the language buttons relabel every card from its id.
          labelLocal: data.scene.cards.find((s) => s.id === p.id)?.labelLocal ?? p.labelLocal,
          language: data.language,
          category: p.category,
          imageKey: p.imageKey,
          ...cells[i],
          isCore: false,
          audio: p.audio,
        }));
      setCards([...cards, ...added]);
      return added.length;
    },
    reset: () => {
      setCards(data.cards);
      setUsage({ taps: 0, sentences: 0 });
    },
  };

  return (
    <main className="mx-auto max-w-3xl p-2">
      <p role="note" className="rounded-xl bg-amber-100 p-3 text-amber-900 print:hidden">
        This is a demo with sample data. Sign in to build a board for the person you care for.
      </p>
      <div
        role="group"
        aria-label="Card language"
        className="my-2 flex flex-wrap gap-2 print:hidden"
      >
        {DEMO_LANGUAGES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={lang === id}
            onClick={() =>
              setParams(
                (p) => {
                  if (id === 'hi') p.delete('lang');
                  else p.set('lang', id);
                  return p;
                },
                { replace: true },
              )
            }
            className={`${pill} ${lang === id ? 'bg-blue-800 text-white' : 'bg-white ring-2 ring-slate-300'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <nav aria-label="Demo sections" className="my-2 flex flex-wrap gap-2 print:hidden">
        {TABS.map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              `${pill} ${isActive ? 'bg-slate-900 text-white' : 'bg-white ring-2 ring-slate-300'}`
            }
          >
            {label}
          </NavLink>
        ))}
        <Link to="/app" className={`${pill} ml-auto bg-green-700 text-white`}>
          Sign in
        </Link>
      </nav>

      {context ? (
        <Outlet context={context} />
      ) : error ? (
        <ErrorState
          message="The demo couldn't load. Please check your connection and try again."
          onRetry={() => {
            setError(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : (
        <Loading label="Opening Arjun's board…" />
      )}

      {/* Only once the board is in, so it isn't pushed down when the board arrives (layout shift). */}
      {context && (
        <footer className="mt-6 space-y-1 border-t border-slate-200 pt-3 text-sm text-slate-700 print:hidden">
          <p>
            The voices here are computer voices (Amazon Polly), made once and saved. On your own
            board they are your voice.
          </p>
          <p>
            Pictures: Twemoji by Twitter and contributors (CC-BY 4.0). Breakfast photo: Unsplash,
            via Wikimedia Commons (CC0).
          </p>
          <button type="button" onClick={context.reset} className="min-h-12 pr-4 underline">
            Reset the demo
          </button>{' '}
          <Link to="/" className="inline-flex min-h-12 items-center underline">
            Back to start
          </Link>
        </footer>
      )}
    </main>
  );
}
