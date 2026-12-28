import { useEffect, useRef, useState } from 'react';
import { alreadySeen, markSeen, SHOW_EVENT } from './walkthroughState';

const STEPS = [
  {
    title: 'Welcome to Bol',
    body: 'Bol is a picture board that helps someone who finds it hard to speak, whether a child or an older person, tell you what they need. This takes under a minute.',
  },
  {
    title: '1. Add the person you care for',
    body: 'Enter their first name, age (optional) and home language. Bol sets up a board with 8 everyday words like Yes, No, Help and More.',
  },
  {
    title: '2. Snap a scene',
    body: 'Take a photo of a table, a shelf or a room. Bol turns the objects in it into picture cards with their names, spoken in your home language.',
  },
  {
    title: '3. Open the board',
    body: 'Hand over the device. Tapping a card speaks the word aloud, and cards can be combined into a short sentence. It works offline too.',
  },
  {
    title: '4. Edit cards and read the weekly report',
    body: 'Change a card’s word, hide it, or record your own voice. The weekly report shows which words are used most and how it is going.',
  },
];

/** A short first-login tour. Shows once per device, and the parent can skip it at any step. */
export function Walkthrough() {
  const [open, setOpen] = useState(() => !alreadySeen());
  const [step, setStep] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const reopen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(SHOW_EVENT, reopen);
    return () => window.removeEventListener(SHOW_EVENT, reopen);
  }, []);

  useEffect(() => {
    if (open) nextRef.current?.focus();
  }, [open, step]);

  if (!open) return null;

  const close = () => {
    markSeen();
    setOpen(false);
  };
  const last = step === STEPS.length - 1;
  const { title, body } = STEPS[step];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-title"
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <p className="text-sm text-slate-600">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 id="walkthrough-title" className="text-2xl font-bold text-slate-900">
          {title}
        </h2>
        <p className="text-lg text-slate-700">{body}</p>
        <div className="flex items-center gap-3">
          <button type="button" onClick={close} className="min-h-12 px-3 text-lg text-slate-700">
            Skip
          </button>
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="ml-auto min-h-12 rounded-xl px-4 text-lg font-semibold ring-2 ring-slate-300"
            >
              Back
            </button>
          )}
          <button
            ref={nextRef}
            type="button"
            onClick={() => (last ? close() : setStep(step + 1))}
            className={`min-h-12 rounded-xl bg-slate-900 px-6 text-lg font-semibold text-white ${step === 0 ? 'ml-auto' : ''}`}
          >
            {last ? 'Get started' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
