import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WakeNotice } from '../components/WakeBanner';
import {
  ApiStatusError,
  backoffMs,
  isWakeError,
  WAKE_MESSAGE,
  wakeStore,
  withWakeRetry,
} from './wake';

const status = (n: number) => new ApiStatusError('/x', n);
const noSleep = () => Promise.resolve();

beforeEach(() => wakeStore.reset());

describe('isWakeError', () => {
  it('treats 502/503/504 and a failed connection as a waking backend', () => {
    for (const n of [502, 503, 504]) expect(isWakeError(status(n))).toBe(true);
    expect(isWakeError(new TypeError('Failed to fetch'))).toBe(true);
  });
  it('does not retry real answers', () => {
    for (const n of [400, 401, 403, 404, 429, 500]) expect(isWakeError(status(n))).toBe(false);
    expect(isWakeError(new Error('boom'))).toBe(false);
  });
});

describe('backoffMs', () => {
  it('doubles from one second', () => {
    expect([0, 1, 2].map((n) => backoffMs(n))).toEqual([1000, 2000, 4000]);
  });
});

describe('withWakeRetry', () => {
  it('returns at once without a banner when the first call works', async () => {
    const seen: boolean[] = [];
    wakeStore.subscribe(() => seen.push(wakeStore.isWaking()));
    await expect(withWakeRetry(async () => 'ok', { sleep: noSleep })).resolves.toBe('ok');
    expect(seen).toEqual([]);
  });

  it('retries a 503 with 1 s, 2 s, 4 s waits, then succeeds on the last retry', async () => {
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(status(503))
      .mockRejectedValueOnce(status(504))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue('awake');
    const waits: number[] = [];
    const sleep = async (ms: number) => void waits.push(ms);
    await expect(withWakeRetry(fn, { sleep })).resolves.toBe('awake');
    expect(fn).toHaveBeenCalledTimes(4);
    expect(waits).toEqual([1000, 2000, 4000]);
  });

  it('gives up after 3 retries and throws the last error', async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(status(503));
    await expect(withWakeRetry(fn, { sleep: noSleep })).rejects.toMatchObject({ status: 503 });
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('does not retry a normal failure', async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(status(401));
    await expect(withWakeRetry(fn, { sleep: noSleep })).rejects.toMatchObject({ status: 401 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('shows the banner while waiting and clears it after success and after giving up', async () => {
    let during: boolean | undefined;
    const ok = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(status(503))
      .mockResolvedValue('awake');
    await withWakeRetry(ok, {
      sleep: async () => void (during = wakeStore.isWaking()),
    });
    expect(during).toBe(true);
    expect(wakeStore.isWaking()).toBe(false);

    const never = vi.fn<() => Promise<string>>().mockRejectedValue(status(504));
    await withWakeRetry(never, { sleep: noSleep }).catch(() => undefined);
    expect(wakeStore.isWaking()).toBe(false);
  });

  it('keeps the banner up while any of several calls is still waiting', () => {
    wakeStore.begin();
    wakeStore.begin();
    wakeStore.end();
    expect(wakeStore.isWaking()).toBe(true);
    wakeStore.end();
    expect(wakeStore.isWaking()).toBe(false);
  });
});

describe('WakeNotice', () => {
  it('is a polite live region with the calm message while waking', () => {
    const html = renderToStaticMarkup(WakeNotice({ waking: true }));
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain(WAKE_MESSAGE);
    expect(WAKE_MESSAGE).toBe('Waking up your board — this takes a few seconds on the free plan');
  });
  it('keeps an empty live region (no text) otherwise', () => {
    const html = renderToStaticMarkup(WakeNotice({ waking: false }));
    expect(html).toContain('role="status"');
    expect(html).not.toContain('Waking up');
  });
});
