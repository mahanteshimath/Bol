/**
 * A new version takes over as soon as it installs (vite.config.ts), and the old one's files go. A
 * page opened before that can fail to load its next screen, so load the new version instead. Once a
 * minute at most: if reloading didn't help, the error screen shows rather than looping.
 */
export function reloadForNewVersion(
  event: Pick<Event, 'preventDefault'>,
  store: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage,
  reload = () => window.location.reload(),
  now = Date.now(),
) {
  if (now - Number(store.getItem('bol.reloaded')) < 60_000) return false;
  store.setItem('bol.reloaded', String(now));
  event.preventDefault();
  reload();
  return true;
}
