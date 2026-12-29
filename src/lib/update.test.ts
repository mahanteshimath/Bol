import { describe, expect, it, vi } from 'vitest';
import { reloadForNewVersion } from './update';

const tab = () => {
  const saved = new Map<string, string>();
  return {
    store: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
    },
    event: { preventDefault: vi.fn() },
    reload: vi.fn(),
  };
};

describe('reloadForNewVersion', () => {
  it('reloads when a screen of the old version is gone', () => {
    const { store, event, reload } = tab();
    expect(reloadForNewVersion(event, store, reload, 1_000_000)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('lets the error screen show instead of reloading again and again', () => {
    const { store, event, reload } = tab();
    reloadForNewVersion(event, store, reload, 1_000_000);
    expect(reloadForNewVersion(event, store, reload, 1_030_000)).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
    expect(reloadForNewVersion(event, store, reload, 1_070_000)).toBe(true);
  });
});
