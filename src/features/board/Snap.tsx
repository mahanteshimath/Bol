import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/States';
import { useBoard } from '../../hooks/useBoard';
import { useOnline } from '../../hooks/useOnline';
import { createCard, snapPhoto, type Suggestion } from '../../lib/api';
import {
  CATEGORY_COLORS,
  defaultTicks,
  freeCells,
  wordKey,
  LANGUAGES,
  type Category,
  type Cell,
  type Language,
} from '../../lib/grid';
import { cropToCard, removeMedia, shrinkPhoto, uploadMedia, type Box } from '../../lib/media';
import { queueUsage } from '../../lib/sync';
import { localStamp } from '../../lib/usage';
import { SceneBoxes } from './SceneBoxes';

type Item = Suggestion & { id: string; checked: boolean; thumb: { blob: Blob; url: string } };

const button =
  'inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-4 text-lg font-semibold disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-slate-900';
const field = 'mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-lg';

const PROBLEM: Record<string, string> = {
  QUOTA_EXCEEDED:
    "You've used today's 30 photo scans. They come back tomorrow. Meanwhile you can draw a box around something and type its word, or add a card yourself.",
  FAILED:
    "We couldn't read that photo just now. You can try again, or draw a box and type the word yourself.",
};

/** One photo → suggested cards you can tick, rename and recolour before anything is saved. */
export default function Snap() {
  const [params] = useSearchParams();
  const childId = params.get('child');
  const navigate = useNavigate();
  const { snapshot, error, reload } = useBoard(childId);
  const online = useOnline();

  const [mode, setMode] = useState<'scene' | 'single'>('scene');
  const [step, setStep] = useState<'pick' | 'working' | 'review'>('pick');
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<{ url: string; bitmap: ImageBitmap }>();
  const [items, setItems] = useState<Item[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [saving, setSaving] = useState(false);

  // What lives outside render state: the uploaded scene photo, blob URLs, and what this page has saved.
  const sceneKey = useRef<string>(undefined);
  const urls = useRef(new Set<string>());
  const bitmap = useRef<ImageBitmap>(undefined);
  const created = useRef<string[]>([]);
  const placed = useRef<Cell[]>([]);

  const dropScene = useCallback(() => {
    if (sceneKey.current) void removeMedia(sceneKey.current).catch(() => undefined);
    sceneKey.current = undefined;
  }, []);
  useEffect(() => {
    const blobUrls = urls.current;
    return () => {
      dropScene();
      blobUrls.forEach(URL.revokeObjectURL);
      bitmap.current?.close(); // The latest bitmap is the one to close, so read it at cleanup time.
    };
  }, [dropScene]);

  if (!childId) return <Navigate to="/app" replace />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!snapshot) return <Loading label="Loading…" />;
  const { child, board, cards } = snapshot;
  const onBoard = new Set(cards.map((c) => wordKey(c.label)));
  const free = freeCells(cards, board.columns ?? 4, board.rows ?? 5).length;

  async function thumbOf(source: ImageBitmap, box: Box) {
    const blob = await cropToCard(source, box);
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return { blob, url };
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMessage('');
    setStep('working');
    setProgress('Getting your photo ready…');
    try {
      const jpeg = await shrinkPhoto(file);
      const bmp = await createImageBitmap(jpeg);
      bitmap.current?.close();
      bitmap.current = bmp;
      const url = URL.createObjectURL(jpeg);
      urls.current.add(url);

      setProgress('Uploading…');
      dropScene();
      sceneKey.current = await uploadMedia('scenes', crypto.randomUUID(), jpeg);
      setPhoto({ url, bitmap: bmp });
      setProgress(
        mode === 'scene' ? 'Finding and naming things… about 15 seconds' : 'Naming your card…',
      );

      let suggestions: Suggestion[] = [];
      try {
        const res = await snapPhoto({ imageKey: sceneKey.current, mode, childId: childId! });
        suggestions = res.cards;
        if (res.error) setMessage(PROBLEM[res.error] ?? PROBLEM.FAILED);
        else if (!suggestions.length)
          setMessage(
            "We couldn't find anything to make a card from. Draw a box around a thing and type its word, or try another photo.",
          );
      } catch (err) {
        setMessage(`${(err as Error).message} You can also draw a box and type the word yourself.`);
      }
      const ticks = defaultTicks(
        suggestions.map((s) => s.label),
        onBoard,
        free,
      );
      setItems(
        await Promise.all(
          suggestions.map(async (s, i) => ({
            ...s,
            id: crypto.randomUUID(),
            checked: ticks[i],
            thumb: await thumbOf(bmp, s.box),
          })),
        ),
      );
      setDrawing(suggestions.length === 0);
      setStep('review');
    } catch {
      setMessage("We couldn't upload that photo. Please check your connection and try again.");
      setStep('pick');
    }
  }

  async function draw(box: Box) {
    if (!photo) return;
    const item: Item = {
      id: crypto.randomUUID(),
      box,
      label: '',
      labelLocal: '',
      category: 'things',
      confidence: 1,
      checked: true,
      thumb: await thumbOf(photo.bitmap, box),
    };
    setItems((list) => [...list, item]);
    setDrawing(false);
  }

  const patch = (id: string, change: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...change } : i)));

  function startOver() {
    dropScene();
    setPhoto(undefined);
    setItems([]);
    setMessage('');
    setDrawing(false);
    setStep('pick');
  }

  async function addCards() {
    const chosen = items.filter((i) => i.checked);
    if (chosen.some((i) => !i.label.trim()))
      return setMessage('Type a word in English for every ticked card, or untick it.');
    const cells = freeCells(
      [...cards, ...placed.current.map((c) => ({ ...c, isCore: false }))],
      board.columns ?? 4,
      board.rows ?? 5,
    );
    // Say so before anything is saved, not halfway through.
    if (chosen.length > cells.length)
      return setMessage(
        `The board has ${cells.length} free space${cells.length === 1 ? '' : 's'}. Untick some cards, or choose a bigger board size in Settings.`,
      );
    setSaving(true);
    setMessage('');
    try {
      for (const item of chosen) {
        const cell = cells.shift();
        if (!cell)
          throw new Error(
            'The board is full. Choose a bigger board size in Settings to add more cards.',
          );
        const imageKey = await uploadMedia('images', crypto.randomUUID(), item.thumb.blob);
        const card = await createCard({
          childId: child.id,
          boardId: board.id,
          label: item.label.trim(),
          labelLocal: item.labelLocal.trim() || undefined,
          language: child.primaryLanguage,
          category: item.category,
          imageKey,
          audioSource: 'none',
          ...cell,
          isCore: false,
          hidden: false,
        }).catch((err: unknown) => {
          void removeMedia(imageKey).catch(() => undefined); // Don't leave an orphaned photo.
          throw err;
        });
        placed.current.push(cell);
        created.current.push(card.id);
        setItems((list) => list.filter((i) => i.id !== item.id)); // A retry only redoes what's left.
        await queueUsage({
          type: 'newCard',
          childId: child.id,
          date: localStamp().date,
          cardId: card.id,
        });
      }
      dropScene();
      navigate(`/app/edit?child=${child.id}&queue=${created.current.join(',')}`);
    } catch (err) {
      setMessage((err as Error).message);
      setSaving(false);
    }
  }

  const ticked = items.filter((i) => i.checked).length;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">Snap a scene</h1>
        <Link to={`/app/edit?child=${child.id}`} className={`${button} ring-2 ring-slate-300`}>
          Add a card yourself
        </Link>
      </div>

      {message && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">
          {message}
        </p>
      )}

      {step === 'pick' && (
        <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
          <p className="text-lg">
            Take one photo of a table or a room. Bol finds the things in it and makes picture cards
            in a few seconds. You can change every word before anything is saved.
          </p>
          <div
            role="group"
            aria-label="What are you photographing?"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                ['scene', 'A whole scene'],
                ['single', 'One thing'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={`${button} ${mode === value ? 'bg-slate-900 text-white' : 'ring-2 ring-slate-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {!online && (
            <p role="status" className="rounded-xl bg-amber-50 p-4 text-amber-900">
              You&apos;re offline. Snap a scene needs a connection; the board itself still works.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <label
              className={`${button} bg-green-700 text-white focus-within:outline-4 focus-within:outline-slate-900`}
            >
              Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={pick}
                disabled={!online}
              />
            </label>
            <label
              className={`${button} ring-2 ring-slate-300 focus-within:outline-4 focus-within:outline-slate-900`}
            >
              Choose photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={pick}
                disabled={!online}
              />
            </label>
          </div>
          <p className="text-sm text-slate-600">
            Your photos are private to your account, and Bol leaves people out of cards. You have 30
            scans a day; a photo with words Bol needs to double-check can use more than one.
          </p>
        </section>
      )}

      {step === 'working' && (
        <p role="status" className="rounded-2xl bg-white p-8 text-center text-xl shadow-sm">
          {progress}
        </p>
      )}

      {step === 'review' && photo && (
        <>
          <SceneBoxes
            url={photo.url}
            items={items}
            drawing={drawing}
            onDraw={(b) => void draw(b)}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={drawing}
              onClick={() => setDrawing(!drawing)}
              className={`${button} ${drawing ? 'bg-slate-900 text-white' : 'ring-2 ring-slate-300'}`}
            >
              {drawing ? 'Drag on the photo to draw a box…' : 'Draw a missing box'}
            </button>
            <button
              type="button"
              onClick={startOver}
              disabled={saving}
              className={`${button} ring-2 ring-slate-300`}
            >
              Start over
            </button>
          </div>

          {items.length > 0 && (
            <p role="status" className="text-lg font-medium">
              {items.length === 1 ? 'Bol suggests 1 card.' : `Bol suggests ${items.length} cards.`}{' '}
              Your board has {free} free space{free === 1 ? '' : 's'}.
            </p>
          )}

          {items.length > 0 && (
            <ol className="space-y-3" aria-label="Suggested cards">
              {items.map((item, n) => (
                <li
                  key={item.id}
                  className="flex gap-3 rounded-xl border-l-8 bg-white p-3 shadow-sm"
                  style={{ borderColor: CATEGORY_COLORS[item.category] }}
                >
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-sm font-bold">{n + 1}</span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => patch(item.id, { checked: e.target.checked })}
                      aria-label={`Add card ${n + 1}`}
                      className="h-7 w-7"
                    />
                  </div>
                  <img
                    src={item.thumb.url}
                    alt=""
                    className="h-20 w-20 shrink-0 rounded-lg object-cover"
                  />
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
                    {onBoard.has(wordKey(item.label)) && (
                      <p className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-800 sm:col-span-3">
                        Already on the board. Tick it only if you want a second card.
                      </p>
                    )}
                    {item.doubtful && (
                      <p className="rounded-lg bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900 sm:col-span-3">
                        {item.wordNote === 'english'
                          ? `Check this word: Bol wasn't sure of the ${LANGUAGES[child.primaryLanguage as Language]} word${item.replaced ? ` (${item.replaced})` : ''}, so this card uses the English word. Type the word your family says, or leave it empty.`
                          : "Check this word: Bol isn't sure it matches the picture."}
                      </p>
                    )}
                    {!item.doubtful && item.wordNote === 'fixed' && item.replaced && (
                      <p className="rounded-lg bg-sky-100 px-3 py-1 text-sm font-semibold text-sky-900 sm:col-span-3">
                        Bol changed {item.replaced} to the usual{' '}
                        {LANGUAGES[child.primaryLanguage as Language]} word. Change it back if your
                        family says it differently.
                      </p>
                    )}
                    <label className="block text-sm font-medium">
                      {LANGUAGES[child.primaryLanguage as Language]}
                      <input
                        value={item.labelLocal}
                        onChange={(e) => patch(item.id, { labelLocal: e.target.value })}
                        maxLength={30}
                        className={field}
                      />
                    </label>
                    <label className="block text-sm font-medium">
                      English
                      <input
                        value={item.label}
                        onChange={(e) => patch(item.id, { label: e.target.value })}
                        maxLength={30}
                        className={field}
                      />
                    </label>
                    <label className="block text-sm font-medium">
                      Kind of word
                      <select
                        value={item.category}
                        onChange={(e) => patch(item.id, { category: e.target.value as Category })}
                        className={field}
                      >
                        {Object.keys(CATEGORY_COLORS).map((c) => (
                          <option key={c} value={c}>
                            {c[0].toUpperCase() + c.slice(1)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <button
            type="button"
            onClick={() => void addCards()}
            disabled={saving || ticked === 0}
            className={`${button} w-full bg-green-700 text-white sm:w-auto`}
          >
            {saving ? 'Adding cards…' : `Add ${ticked} card${ticked === 1 ? '' : 's'}`}
          </button>
          <p className="text-sm text-slate-600">
            Next you can record your own voice for each new card.
          </p>
        </>
      )}
    </div>
  );
}
