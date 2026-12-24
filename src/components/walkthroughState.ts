const SEEN_KEY = 'bol.walkthrough.seen';
export const SHOW_EVENT = 'bol:show-walkthrough';

/** Opens the tour again, from Settings. */
export const showWalkthrough = () => window.dispatchEvent(new Event(SHOW_EVENT));

export function alreadySeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Private mode: the tour will simply show again next time.
  }
}