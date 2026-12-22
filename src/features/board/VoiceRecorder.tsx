import { useEffect, useRef, useState } from 'react';
import { updateCard, type Card } from '../../lib/api';
import { needsParentVoice } from '../../lib/fallback';
import { LANGUAGES, type Language } from '../../lib/grid';
import { isMediaKey, removeMedia, uploadMedia } from '../../lib/media';
import { voice } from '../../lib/voice';

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
const MAX_MS = 3000;
const button =
  'min-h-12 rounded-xl px-4 text-lg font-semibold disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-slate-900';

/** Press-and-hold to record up to 3 seconds of the parent's voice for one card. */
export function VoiceRecorder({
  card,
  disabled,
  onSaved,
}: {
  card: Card;
  disabled: boolean;
  onSaved: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [take, setTake] = useState<{ blob: Blob; url: string }>();
  const [message, setMessage] = useState('');
  const held = useRef(false);
  const recorder = useRef<MediaRecorder | undefined>(undefined);
  const timer = useRef(0);

  useEffect(
    () => () => {
      if (take) URL.revokeObjectURL(take.url);
    },
    [take],
  );

  async function start() {
    held.current = true;
    setMessage('');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      held.current = false;
      setMessage(
        (e as Error).name === 'NotAllowedError'
          ? "Bol needs your microphone to record your voice. Please allow it in your browser's site settings, then try again."
          : "We couldn't find a microphone on this phone.",
      );
      return;
    }
    // Released while the permission prompt was open: nothing to record yet.
    if (!held.current) {
      stream.getTracks().forEach((t) => t.stop());
      setMessage('Microphone ready. Press and hold to record.');
      return;
    }
    const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      clearTimeout(timer.current);
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
      if (blob.size) setTake({ blob, url: URL.createObjectURL(blob) });
    };
    recorder.current = rec;
    rec.start();
    setRecording(true);
    timer.current = window.setTimeout(stop, MAX_MS);
  }

  function stop() {
    held.current = false;
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }

  async function save() {
    if (!take) return;
    setSaving(true);
    setMessage('');
    try {
      const old = card.audioKey;
      const audioKey = await uploadMedia('audio', `${card.id}-${Date.now()}`, take.blob);
      await updateCard({ id: card.id, audioKey, audioSource: 'parent' });
      await voice.load(card.id, take.blob);
      if (isMediaKey(old)) await removeMedia(old).catch(() => undefined);
      setTake(undefined);
      onSaved();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const isHoldKey = (key: string) => key === ' ' || key === 'Enter';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={disabled || saving}
          className={`${button} min-h-16 touch-none select-none ${recording ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'}`}
          onPointerDown={start}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (!isHoldKey(e.key)) return;
            e.preventDefault();
            if (!e.repeat) void start();
          }}
          onKeyUp={(e) => isHoldKey(e.key) && stop()}
        >
          {recording
            ? 'Recording… let go to stop'
            : take
              ? 'Hold to record again'
              : 'Hold to record'}
        </button>
        {card.audioSource !== 'none' && !take && (
          <button
            type="button"
            className={`${button} ring-2 ring-slate-300`}
            onClick={() => void voice.speak(card)}
          >
            {card.audioSource === 'parent' ? 'Play saved voice' : 'Play computer voice'}
          </button>
        )}
      </div>
      {take && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={`${button} ring-2 ring-slate-300`}
            onClick={() => void new Audio(take.url).play()}
          >
            Play
          </button>
          <button
            type="button"
            disabled={disabled || saving}
            className={`${button} bg-green-700 text-white`}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save voice'}
          </button>
        </div>
      )}
      {card.audioSource === 'polly' && (
        <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-900">
          {needsParentVoice(card)
            ? `Record your voice for the ${LANGUAGES[card.language as Language]} word. Until then Bol says the English word in a computer voice.`
            : 'A computer voice says this word for now. Record your own voice to replace it.'}
        </p>
      )}
      <p className="text-sm text-slate-600">
        Say the word the way you say it at home. Up to 3 seconds.
      </p>
      {message && (
        <p role="alert" className="text-red-800">
          {message}
        </p>
      )}
    </div>
  );
}
