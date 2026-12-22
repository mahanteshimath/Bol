import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

const HOLD_MS = 3000;
const R = 20;
const C = 2 * Math.PI * R;

/** Small lock: hold for 3 seconds to leave child mode. Releasing early resets it. */
export function LockButton({ onUnlock }: { onUnlock: () => void }) {
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => () => cancelAnimationFrame(frame.current ?? 0), []);

  function start() {
    if (frame.current !== undefined) return;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min((t - t0) / HOLD_MS, 1);
      setProgress(p);
      if (p < 1) frame.current = requestAnimationFrame(tick);
      else {
        frame.current = undefined;
        setProgress(0);
        onUnlock();
      }
    };
    frame.current = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame.current ?? 0);
    frame.current = undefined;
    setProgress(0);
  }

  const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  return (
    <button
      type="button"
      aria-label="Caregiver exit: hold for 3 seconds"
      title="Hold for 3 seconds"
      className="relative h-12 w-12 touch-none rounded-full text-slate-500 select-none focus-visible:outline-4 focus-visible:outline-slate-900"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (!isHoldKey(e)) return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => isHoldKey(e) && stop()}
    >
      <svg viewBox="0 0 48 48" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="24" cy="24" r={R} fill="none" stroke="#e2e8f0" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={R}
          fill="none"
          stroke="#0f172a"
          strokeWidth="4"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
        />
      </svg>
      <span aria-hidden className="relative text-lg">
        🔒
      </span>
    </button>
  );
}
