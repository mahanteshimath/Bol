import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaregiverHints } from './CaregiverHints';
import { dismissHint, HINTS, pendingHints } from './hints';

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

const html = () =>
  renderToStaticMarkup(<CaregiverHints pending={pendingHints()} onDismiss={() => {}} />);

describe('caregiver hints', () => {
  it('shows both the first time, each with a labelled Got it button', () => {
    expect(pendingHints()).toEqual(['lock', 'sentence']);
    const markup = html();
    expect(markup).toContain('Hold the lock for 3 seconds to leave child mode.');
    expect(markup).toContain('then press Speak.');
    for (const { id } of HINTS) {
      expect(markup).toContain(`id="hint-${id}"`);
      expect(markup).toContain(`aria-describedby="hint-${id}"`);
    }
    expect(markup.match(/>Got it</g)).toHaveLength(2);
  });

  it('keeps the buttons reachable by switch scanning and by a direct tap', () => {
    const markup = html();
    expect(markup).not.toContain('data-noscan');
    expect(markup.match(/data-direct/g)).toHaveLength(2);
  });

  it('hides a dismissed hint and keeps the other', () => {
    dismissHint('lock');
    expect(pendingHints()).toEqual(['sentence']);
    expect(html()).not.toContain('Hold the lock');
    expect(html()).toContain('then press Speak.');
  });

  it('stays dismissed on this device', () => {
    for (const { id } of HINTS) dismissHint(id);
    expect([...stored.keys()]).toEqual(['bol.hint.lock', 'bol.hint.sentence']);
    expect(pendingHints()).toEqual([]);
  });

  it('still shows, without failing, when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(() => dismissHint('lock')).not.toThrow();
    expect(pendingHints()).toEqual(['lock', 'sentence']);
  });
});
