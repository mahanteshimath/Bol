/** One-time hints for the caregiver, shown before the board when they open child mode. */
export const HINTS = [
  { id: 'lock', text: 'Your board is locked. Hold the lock for 3 seconds to leave child mode.' },
  { id: 'sentence', text: "Tap 2 or more cards, like 'more' + 'curd rice', then press Speak." },
] as const;

export type HintId = (typeof HINTS)[number]['id'];

/**
 * Router state on every caregiver link into child mode. Opening the installed app has none, so a
 * child opening their own board is never stopped by a hint.
 */
export const FROM_CAREGIVER = { caregiver: true };

const key = (id: HintId) => `bol.hint.${id}`;

/** The hints not yet dismissed on this device. */
export function pendingHints(): HintId[] {
  return HINTS.map((h) => h.id).filter((id) => {
    try {
      return localStorage.getItem(key(id)) !== '1';
    } catch {
      return true;
    }
  });
}

export function dismissHint(id: HintId) {
  try {
    localStorage.setItem(key(id), '1');
  } catch {
    // Private mode: the hint will simply show again next time.
  }
}
