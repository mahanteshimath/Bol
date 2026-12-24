import { useWaking, WAKE_MESSAGE } from '../lib/wake';

/** The calm message itself; `WakeBanner` shows it while a call waits on a waking backend. */
export function WakeNotice({ waking }: { waking: boolean }) {
  // The live region stays in the page so a screen reader announces the text when it appears.
  return (
    <div role="status" aria-live="polite" className={waking ? undefined : 'sr-only'}>
      {waking && (
        <p className="rounded-xl bg-amber-100 p-3 text-center text-lg text-amber-900">
          {WAKE_MESSAGE}
        </p>
      )}
    </div>
  );
}

export function WakeBanner() {
  return <WakeNotice waking={useWaking()} />;
}
