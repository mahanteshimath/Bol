import { useSyncExternalStore } from 'react';

/** Shown while the free-plan backend wakes up after an idle spell. */
export const WAKE_MESSAGE = 'Waking up your board — this takes a few seconds on the free plan';

/** A response from the Bol API that is not 2xx. */
export class ApiStatusError extends Error {
  constructor(
    readonly path: string,
    readonly status: number,
  ) {
    super(`Bol API ${path} ${status}`);
  }
}

/**
 * A backend that is still waking answers 502/503/504, or the request never connects (fetch throws
 * a TypeError). Anything else (400, 401, 403, 404, 429, 500…) is a real answer and is not retried.
 */
export function isWakeError(e: unknown): boolean {
  if (e instanceof ApiStatusError) return [502, 503, 504].includes(e.status);
  return e instanceof TypeError || (e instanceof DOMException && e.name === 'AbortError');
}

/** How many calls are waiting on a waking backend right now; the banner shows while it is above 0. */
let waiting = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const wakeStore = {
  begin() {
    waiting++;
    emit();
  },
  end() {
    waiting = Math.max(0, waiting - 1);
    emit();
  },
  isWaking: () => waiting > 0,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  reset() {
    waiting = 0;
    emit();
  },
};
export const useWaking = () =>
  useSyncExternalStore(wakeStore.subscribe, wakeStore.isWaking, () => false);

export const MAX_RETRIES = 3;
export const BASE_DELAY_MS = 1000;
/** 1 s, 2 s, 4 s: at most 7 s of waiting on top of the calls themselves. */
export const backoffMs = (retry: number, base = BASE_DELAY_MS) => base * 2 ** retry;

type Options = {
  retries?: number;
  baseMs?: number;
  sleep?: (ms: number) => Promise<void>;
  tracker?: Pick<typeof wakeStore, 'begin' | 'end'>;
};

/**
 * Runs `fn`; if the backend looks asleep, waits (bounded exponential backoff, up to 3 retries) and
 * tries again, showing the waking banner meanwhile. The last error is thrown after the last retry.
 */
export async function withWakeRetry<T>(fn: () => Promise<T>, opts: Options = {}): Promise<T> {
  const {
    retries = MAX_RETRIES,
    baseMs = BASE_DELAY_MS,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    tracker = wakeStore,
  } = opts;
  let banner = false;
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (e) {
        if (attempt >= retries || !isWakeError(e)) throw e;
        if (!banner) {
          banner = true;
          tracker.begin();
        }
        await sleep(backoffMs(attempt, baseMs));
      }
    }
  } finally {
    if (banner) tracker.end();
  }
}
