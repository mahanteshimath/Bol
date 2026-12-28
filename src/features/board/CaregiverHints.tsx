import { useEffect, useRef } from 'react';
import { HINTS, type HintId } from './hints';

/**
 * Takes the board's place until read, so no card is ever moved, covered or reflowed. The buttons
 * are ordinary buttons, so switch scanning and dwell reach them; data-direct lets a caregiver's
 * own tap press them while the rest of the screen is acting as a switch.
 */
export function CaregiverHints({
  pending,
  onDismiss,
}: {
  pending: readonly HintId[];
  onDismiss: (id: HintId) => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), [pending.length]);

  return (
    <section aria-labelledby="hints-title" className="mx-auto max-w-md space-y-4 p-3">
      <h2 id="hints-title" className="text-2xl font-bold">
        For the caregiver
      </h2>
      <p className="text-slate-700">Read these once, then hand over the board.</p>
      {HINTS.filter((h) => pending.includes(h.id)).map((h, i) => (
        <div key={h.id} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <p id={`hint-${h.id}`} className="text-lg">
            {h.text}
          </p>
          <button
            ref={i === 0 ? first : undefined}
            type="button"
            data-direct
            aria-describedby={`hint-${h.id}`}
            onClick={() => onDismiss(h.id)}
            className="min-h-12 rounded-xl bg-slate-900 px-6 text-lg font-semibold text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Got it
          </button>
        </div>
      ))}
    </section>
  );
}
