import { useState } from 'react';
import { alexaHelp, updateChild, type Child } from '../../lib/api';
import { announce, voiceMonkey, VOICE_MONKEY_CONNECT } from '../../lib/alexa';
import { db } from '../../lib/db';

type AccessFields = Pick<Child, 'scanMs' | 'dwellMs' | 'bigTiles' | 'needsRow' | 'helpButton'>;

const SCAN = [0, 1000, 1500, 2000, 3000];
const DWELL = [0, 800, 1200, 2000];
const seconds = (ms: number) => (ms ? `${ms / 1000} seconds` : 'Off');
const row = 'flex min-h-12 items-center gap-3 text-lg';
const select = 'min-h-12 rounded-xl border-2 border-slate-300 bg-white px-3 text-lg';
const button =
  'min-h-12 rounded-xl px-5 text-lg font-semibold focus-visible:outline-4 focus-visible:outline-slate-900';

/** For older adults and people with paralysis or tremor: how the board is used, not what's on it. */
export function Access({ child, onSaved }: { child: Child; onSaved: (c: Child) => void }) {
  const [error, setError] = useState('');

  async function save(patch: Partial<AccessFields>) {
    setError('');
    const before = Object.fromEntries(
      Object.keys(patch).map((k) => [k, child[k as keyof AccessFields] ?? null]),
    );
    const apply = (p: Partial<AccessFields>) => {
      onSaved({ ...child, ...p });
      // The board on this device opens from its saved copy: change it too so it takes effect now.
      void db.boards.update(child.id, (s) => void Object.assign(s.child, p));
    };
    apply(patch);
    try {
      await updateChild({ id: child.id, ...patch });
    } catch (e) {
      apply(before);
      setError((e as Error).message);
    }
  }

  const checks = [
    ['bigTiles', 'Big, high-contrast cards', 'Larger words and thick edges. Cards stay in place.'],
    [
      'needsRow',
      'Quick needs row',
      'Pain, toilet, water, medicine, turn me, hot, cold, call someone.',
    ],
    ['helpButton', 'HELP button', 'A loud alarm on this device, and a call on Alexa if connected.'],
  ] as const;
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Access</h3>
      <p className="text-slate-700">
        For {child.name} if tapping is hard: after a stroke, with paralysis or tremor, or with low
        vision.
      </p>
      <label className={row}>
        Switch scanning
        <select
          className={select}
          value={child.scanMs ?? 0}
          onChange={(e) => void save({ scanMs: Number(e.target.value) })}
        >
          {SCAN.map((ms) => (
            <option key={ms} value={ms}>
              {seconds(ms)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-slate-600">
        The board lights one row at a time, then one card. Any key, a Bluetooth switch, or a tap
        anywhere on the screen chooses what is lit.
      </p>
      <label className={row}>
        Dwell to select
        <select
          className={select}
          value={child.dwellMs ?? 0}
          onChange={(e) => void save({ dwellMs: Number(e.target.value) })}
        >
          {DWELL.map((ms) => (
            <option key={ms} value={ms}>
              {seconds(ms)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-slate-600">
        For a mouse, head mouse or eye tracker: rest the pointer on a card and it is chosen.
      </p>
      {checks.map(([key, label, hint]) => (
        <div key={key}>
          <label className={row}>
            <input
              type="checkbox"
              className="h-7 w-7"
              checked={!!child[key]}
              onChange={(e) => void save({ [key]: e.target.checked })}
            />
            {label}
          </label>
          <p className="ml-10 text-sm text-slate-600">{hint}</p>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

const SKILL_URL = import.meta.env.VITE_ALEXA_SKILL_URL as string | undefined;
const HELP_ERRORS: Record<string, string> = {
  NOT_LINKED: 'Alexa is not linked yet. Press Connect Alexa first.',
  TOO_SOON: 'Alexa allows one HELP chime every 30 seconds. Try again shortly.',
  FAILED: "Alexa didn't answer. Check the Echo is online and try again.",
};

/** Alexa for this account (the HELP chime) and this device (speaking sentences aloud). */
export function Alexa() {
  const [vm, setVm] = useState(
    () => voiceMonkey.get() ?? { token: '', device: '', speakSentences: true },
  );
  const [status, setStatus] = useState('');

  async function testHelp() {
    setStatus('Ringing…');
    try {
      const { error } = await alexaHelp();
      setStatus(error ? (HELP_ERRORS[error] ?? error) : 'Sent. Your Echo should chime now.');
    } catch (e) {
      setStatus((e as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold">HELP on every Echo</h3>
        <p className="text-slate-700">
          Link once, and HELP on the board rings each Echo in the home like a doorbell, so a
          caregiver in another room hears it.
        </p>
        {SKILL_URL ? (
          <div className="flex flex-wrap gap-3">
            <a
              href={SKILL_URL}
              target="_blank"
              rel="noreferrer"
              className={`${button} inline-flex items-center bg-sky-700 text-white`}
            >
              Connect Alexa
            </a>
            <button
              type="button"
              onClick={() => void testHelp()}
              className={`${button} ring-2 ring-slate-300`}
            >
              Test HELP chime
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            The Bol Alexa skill isn&apos;t switched on for this site yet (see docs/ALEXA.md).
          </p>
        )}
      </div>

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = { ...vm, token: vm.token.trim(), device: vm.device.trim() };
          voiceMonkey.set(v.token && v.device ? v : undefined);
          setStatus(v.token && v.device ? 'Saved on this device.' : 'Alexa speaking is off.');
        }}
      >
        <h3 className="text-lg font-semibold">Say sentences on Alexa</h3>
        <p className="text-slate-700">
          With the free Voice Monkey skill, Speak also says the sentence on an Echo, and HELP says
          who needs help. Enable it, make a device, then copy its token and device name here.{' '}
          <a href={VOICE_MONKEY_CONNECT} target="_blank" rel="noreferrer" className="underline">
            Open Voice Monkey
          </a>
        </p>
        <label className="block text-lg">
          Token
          <input
            value={vm.token}
            onChange={(e) => setVm({ ...vm, token: e.target.value })}
            autoComplete="off"
            className="mt-1 block min-h-12 w-full rounded-xl border-2 border-slate-300 px-3"
          />
        </label>
        <label className="block text-lg">
          Device name
          <input
            value={vm.device}
            onChange={(e) => setVm({ ...vm, device: e.target.value })}
            placeholder="living-room"
            className="mt-1 block min-h-12 w-full rounded-xl border-2 border-slate-300 px-3"
          />
        </label>
        <label className={row}>
          <input
            type="checkbox"
            className="h-7 w-7"
            checked={vm.speakSentences}
            onChange={(e) => setVm({ ...vm, speakSentences: e.target.checked })}
          />
          Say each sentence on Alexa when Speak is pressed
        </label>
        <div className="flex flex-wrap gap-3">
          <button className={`${button} bg-slate-900 text-white`}>Save</button>
          <button
            type="button"
            onClick={() =>
              setStatus(
                announce('Bol is connected.', { language: 'en-IN' })
                  ? 'Sent. Your Echo should speak now.'
                  : 'Save a token and device first.',
              )
            }
            className={`${button} ring-2 ring-slate-300`}
          >
            Test
          </button>
        </div>
        <p className="text-sm text-slate-600">The token is kept on this device only.</p>
      </form>
      <p role="status" className="text-lg text-slate-900">
        {status}
      </p>
    </div>
  );
}
