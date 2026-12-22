import { useState } from 'react';
import { AuthGate } from '../../app/AuthGate';
import { apiCall } from '../../lib/backend';

/**
 * Alexa account linking: the Alexa app opens /api/oauth/authorize, which checks the request and
 * sends the parent here. Once signed in they agree, and Bol returns them to Alexa with a one-time code.
 */
export default function AlexaLink() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = Object.fromEntries(new URLSearchParams(window.location.search));

  async function allow() {
    setBusy(true);
    setError('');
    try {
      const { redirect, error: refused } = await apiCall<{ redirect?: string; error?: string }>(
        '/oauth/code',
        query,
      );
      if (!redirect) throw new Error(refused);
      window.location.assign(redirect);
    } catch {
      setError('This link has expired. Please start again from the Alexa app.');
      setBusy(false);
    }
  }

  return (
    <AuthGate>
      {() => (
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
          <h1 className="text-2xl font-bold text-slate-900">Link Bol with Alexa</h1>
          <p className="text-base text-slate-700">
            When your child presses HELP on their board, your Echo will chime like a doorbell. Alexa
            gets nothing else from Bol.
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            onClick={() => void allow()}
            disabled={busy}
            className="w-full rounded-lg bg-slate-900 px-4 py-3 text-base font-semibold text-white disabled:opacity-60"
          >
            Allow
          </button>
        </main>
      )}
    </AuthGate>
  );
}
