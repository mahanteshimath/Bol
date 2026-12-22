import { useEffect, useMemo, useState } from 'react';
import { FRIENDLY_ERROR, type Card } from '../lib/api';
import { LAST_CHILD, type BoardSnapshot } from '../lib/db';
import { fillMissingVoices } from '../lib/fallback';
import { cachedMedia, isMediaKey } from '../lib/media';
import { flushUsage, localBoard, syncBoard } from '../lib/sync';
import { voice } from '../lib/voice';

/** The device copy renders first; the cloud copy replaces it when reachable. */
export function useBoard(childId: string | null) {
  const [snapshot, setSnapshot] = useState<BoardSnapshot>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!childId) return;
    localStorage.setItem(LAST_CHILD, childId);
    let live = true;
    localBoard(childId).then(async (local) => {
      if (live && local) setSnapshot(local);
      let shown = !!local;
      try {
        const fresh = await syncBoard(childId);
        shown = true;
        if (live) setSnapshot(fresh);
        // Cards without a recording get a computer voice; reload once to pick the new audio up.
        if (await fillMissingVoices(fresh.cards)) {
          const withVoices = await syncBoard(childId);
          if (live) setSnapshot(withVoices);
        }
      } catch {
        if (live && !shown) setError(FRIENDLY_ERROR);
      }
    });
    return () => {
      live = false;
    };
  }, [childId, attempt]);

  const reload = () => {
    setError('');
    setAttempt((n) => n + 1);
  };
  return { snapshot, error, reload };
}

/** Object URLs for card images, and every recording decoded into the voice ahead of the first tap. */
export function useBoardMedia(cards: readonly Card[] | undefined) {
  const [images, setImages] = useState<Record<string, string>>({});
  const keys = useMemo(
    () => (cards ?? []).map((c) => `${c.id}|${c.imageKey}|${c.audioKey ?? ''}`).join(),
    [cards],
  );

  useEffect(() => {
    let live = true;
    const urls: Record<string, string> = {};
    (async () => {
      const all = cards ?? [];
      // Pictures first (read together), so tiles show at once; recordings are decoded after.
      const withImage = all.filter((c) => isMediaKey(c.imageKey));
      const blobs = await Promise.all(withImage.map((c) => cachedMedia(c.imageKey)));
      if (!live) return;
      withImage.forEach((c, i) => {
        if (blobs[i]) urls[c.imageKey] = URL.createObjectURL(blobs[i]);
      });
      setImages({ ...urls });
      await Promise.all(
        all.map(async (c) => {
          const audio = isMediaKey(c.audioKey) && (await cachedMedia(c.audioKey));
          if (audio) await voice.load(c.id, audio);
          else voice.forget(c.id);
        }),
      );
    })();
    return () => {
      live = false;
      Object.values(urls).forEach(URL.revokeObjectURL);
    };
    // keys captures every field that matters; a fresh snapshot with the same media is a no-op.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);

  return images;
}

/** Syncs queued taps now, every 60 s, when the connection returns and when the app is reopened. */
export function useUsageSync() {
  useEffect(() => {
    const flush = () => void flushUsage();
    const onVisible = () => document.visibilityState === 'visible' && flush();
    flush();
    const timer = setInterval(flush, 60_000);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
