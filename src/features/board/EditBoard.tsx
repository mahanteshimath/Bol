import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/States';
import { useBoard, useBoardMedia } from '../../hooks/useBoard';
import { useOnline } from '../../hooks/useOnline';
import { createCard, newVoice, updateCard, type Card } from '../../lib/api';
import type { BoardSnapshot } from '../../lib/db';
import {
  CATEGORY_COLORS,
  freeCells,
  LANGUAGES,
  type Category,
  type Language,
} from '../../lib/grid';
import { cropToCard, isMediaKey, removeMedia, uploadMedia } from '../../lib/media';
import { queueUsage } from '../../lib/sync';
import { localStamp } from '../../lib/usage';
import { BoardGrid } from './BoardGrid';
import { FROM_CAREGIVER } from './hints';
import { VoiceRecorder } from './VoiceRecorder';

const field = 'mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-lg';
const button =
  'inline-flex min-h-12 cursor-pointer items-center rounded-xl px-4 text-lg font-semibold disabled:opacity-50';

/** Parent mode: add photo cards, record a voice per card, hide or show cards. */
export default function EditBoard() {
  const [params] = useSearchParams();
  const childId = params.get('child');
  const { snapshot, error, reload } = useBoard(childId);
  const images = useBoardMedia(snapshot?.cards);
  const online = useOnline();
  const [pickedId, setPickedId] = useState<string>();
  // After Snap a scene: ?queue=id1,id2 steps through the new cards so each gets the parent's voice.
  const queue = (params.get('queue') ?? '').split(',').filter(Boolean);
  const [step, setStep] = useState(0);
  const inQueue = step < queue.length;
  const selectedId = inQueue ? queue[step] : pickedId;

  if (!childId) return <Navigate to="/app" replace />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!snapshot) return <Loading label="Loading cards…" />;

  const { child, board, cards } = snapshot;
  const selected = cards.find((c) => c.id === selectedId);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">{child.name}&apos;s cards</h1>
        <Link to={`/app/snap?child=${child.id}`} className={`${button} bg-green-700 text-white`}>
          Snap a scene
        </Link>
        <Link
          to={`/app/board?child=${child.id}`}
          state={FROM_CAREGIVER}
          className={`${button} bg-slate-900 text-white`}
        >
          Open board
        </Link>
      </div>
      {!online && (
        <p role="status" className="rounded-xl bg-amber-50 p-4 text-amber-900">
          You&apos;re offline. The board still works; adding cards and saving voices need a
          connection.
        </p>
      )}

      {inQueue ? (
        <section
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-green-50 p-4"
        >
          <p className="mr-auto text-lg font-medium">
            Your new cards are ready. Record your voice for each one: card {step + 1} of{' '}
            {queue.length}.
          </p>
          <button
            type="button"
            onClick={() => setStep(step + 1)}
            className={`${button} ring-2 ring-slate-300`}
          >
            {step + 1 < queue.length ? 'Skip this card' : 'Finish'}
          </button>
        </section>
      ) : (
        <AddCard
          snapshot={snapshot}
          disabled={!online}
          onSaved={(card) => {
            setPickedId(card.id);
            reload();
          }}
        />
      )}

      {selected && (
        <section
          aria-labelledby="card-title"
          className="space-y-4 rounded-2xl bg-white p-6 shadow-sm"
        >
          <h2 id="card-title" className="text-xl font-semibold">
            {selected.labelLocal || selected.label}
            {selected.labelLocal && (
              <span className="ml-2 text-base font-normal text-slate-600">{selected.label}</span>
            )}
          </h2>
          <VoiceRecorder
            key={selected.id}
            card={selected}
            disabled={!online}
            onSaved={() => {
              reload();
              if (inQueue) setStep(step + 1);
            }}
          />
          <EditWords
            key={`words-${selected.id}`}
            card={selected}
            disabled={!online}
            onSaved={reload}
          />
          {!selected.isCore && <HideToggle card={selected} disabled={!online} onChanged={reload} />}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Board</h2>
        <p className="text-slate-600">
          Tap a card to record your voice or change its words. Cards never move.
        </p>
        <BoardGrid
          cards={cards}
          columns={board.columns ?? 4}
          rows={board.rows ?? 5}
          images={images}
          onTap={(c) => {
            setStep(queue.length); // Choosing a card yourself ends the guided pass.
            setPickedId(c.id);
          }}
          selectedId={selectedId}
          showHidden
        />
      </section>
    </div>
  );
}

/**
 * Fix a card's words after it is on the board. The card keeps its place. A computer voice is made
 * again for the new word; a parent's recording is kept. Core words keep their English name.
 */
function EditWords({
  card,
  disabled,
  onSaved,
}: {
  card: Card;
  disabled: boolean;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const label = card.isCore ? card.label : String(f.get('label')).trim();
    const labelLocal = String(f.get('labelLocal')).trim() || null;
    const reworded = label !== card.label || labelLocal !== (card.labelLocal || null);
    setSaving(true);
    setMessage(undefined);
    try {
      await updateCard({
        id: card.id,
        label,
        labelLocal,
        ...(!card.isCore && { category: f.get('category') as Category }),
        ...(reworded && newVoice(card)),
      });
      if (reworded && card.audioSource === 'polly' && isMediaKey(card.audioKey))
        void removeMedia(card.audioKey).catch(() => undefined);
      setMessage({ ok: true, text: 'Saved' });
      onSaved();
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-xl ring-2 ring-slate-200">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 text-lg font-semibold">
        Change the words
      </summary>
      <form onSubmit={(e) => void submit(e)} className="space-y-3 p-4 pt-0">
        {!card.isCore && (
          <label className="block font-medium">
            Word in English
            <input
              name="label"
              required
              maxLength={30}
              pattern=".*\S.*"
              defaultValue={card.label}
              className={field}
            />
          </label>
        )}
        <label className="block font-medium">
          Word in {LANGUAGES[card.language as Language]}
          <input
            name="labelLocal"
            maxLength={30}
            defaultValue={card.labelLocal ?? ''}
            className={field}
          />
        </label>
        {!card.isCore && (
          <label className="block font-medium">
            Kind of word
            <select name="category" defaultValue={card.category} className={field}>
              {Object.keys(CATEGORY_COLORS).map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </label>
        )}
        {card.audioSource === 'parent' && (
          <p className="text-sm text-slate-600">
            Your recording stays. Record again if the word you say has changed.
          </p>
        )}
        <div className="flex items-center gap-3">
          <button disabled={disabled || saving} className={`${button} bg-slate-900 text-white`}>
            {saving ? 'Saving…' : 'Save words'}
          </button>
          {message && (
            <span role="status" className={message.ok ? 'text-green-800' : 'text-red-800'}>
              {message.text}
            </span>
          )}
        </div>
      </form>
    </details>
  );
}

function HideToggle({
  card,
  disabled,
  onChanged,
}: {
  card: Card;
  disabled: boolean;
  onChanged: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function toggle() {
    setSaving(true);
    setError('');
    try {
      await updateCard({ id: card.id, hidden: !card.hidden });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        disabled={disabled || saving}
        onClick={() => void toggle()}
        className={`${button} ring-2 ring-slate-300`}
      >
        {card.hidden ? 'Show on board' : 'Hide from board'}
      </button>
      <p className="mt-1 text-sm text-slate-600">
        Hidden cards keep their place for when you show them again.
      </p>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

function AddCard({
  snapshot,
  disabled,
  onSaved,
}: {
  snapshot: BoardSnapshot;
  disabled: boolean;
  onSaved: (card: Card) => void;
}) {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { child, board, cards } = snapshot;
  const cell = freeCells(cards, board.columns ?? 4, board.rows ?? 5)[0];

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const blob = await cropToCard(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("That photo couldn't be read. Please try another one.");
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!photo || !cell) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    setSaving(true);
    setError('');
    let imageKey = '';
    try {
      imageKey = await uploadMedia('images', crypto.randomUUID(), photo.blob);
      const card = await createCard({
        childId: child.id,
        boardId: board.id,
        label: String(f.get('label')).trim(),
        labelLocal: String(f.get('labelLocal')).trim() || undefined,
        language: child.primaryLanguage,
        category: f.get('category') as Category,
        imageKey,
        audioSource: 'none',
        ...cell,
        isCore: false,
        hidden: false,
      });
      await queueUsage({
        type: 'newCard',
        childId: child.id,
        date: localStamp().date,
        cardId: card.id,
      });
      form.reset();
      setPhoto(undefined);
      onSaved(card);
    } catch (err) {
      if (imageKey) void removeMedia(imageKey).catch(() => undefined); // Don't leave an orphaned photo.
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="add-title" className="rounded-2xl bg-white p-6 shadow-sm">
      <h2 id="add-title" className="mb-3 text-xl font-semibold">
        Add a card
      </h2>
      {!cell ? (
        <p className="text-slate-700">
          The board is full. Choose a bigger board size in Settings to add more cards.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {photo && (
              <img
                src={photo.url}
                alt="Card photo preview"
                className="h-32 w-32 rounded-xl object-cover"
              />
            )}
            <label
              className={`${button} bg-slate-900 text-white focus-within:outline-4 focus-within:outline-slate-900`}
            >
              Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={pick}
                disabled={disabled}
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
                disabled={disabled}
              />
            </label>
          </div>
          <label className="block font-medium">
            Word in English
            <input name="label" required maxLength={30} pattern=".*\S.*" className={field} />
          </label>
          <label className="block font-medium">
            Word in {LANGUAGES[child.primaryLanguage as Language]} (optional)
            <input name="labelLocal" maxLength={30} className={field} />
          </label>
          <label className="block font-medium">
            Kind of word
            <select name="category" defaultValue="things" className={field}>
              {Object.keys(CATEGORY_COLORS).map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </label>
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
          <button
            disabled={disabled || saving || !photo}
            className={`${button} bg-green-700 text-white`}
          >
            {saving ? 'Saving…' : photo ? 'Save card' : 'Add a photo first'}
          </button>
        </form>
      )}
    </section>
  );
}
