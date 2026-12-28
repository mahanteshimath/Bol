import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ensureProfile } from '../lib/api';
import { backend } from '../lib/backend';

type Mode = 'signIn' | 'signUp' | 'forgot' | 'reset' | 'sent';
type AuthError = { code?: string; status?: number; message?: string } | null | undefined;

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match.',
  EMAIL_NOT_VERIFIED: 'Please open the link we emailed you first. We have sent it again.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    'There is already an account with that email. Please sign in.',
  PASSWORD_TOO_SHORT: 'Please use at least 8 characters for the password.',
  INVALID_TOKEN: 'That reset link has expired. Please ask for a new one.',
};
const friendly = (e: NonNullable<AuthError>) =>
  (e.code && MESSAGES[e.code]) ||
  (e.status === 0 ? "We couldn't reach Bol just now. Please check your connection." : e.message) ||
  'Something went wrong. Please try again.';

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-base';
const button =
  'w-full rounded-lg bg-slate-900 px-4 py-3 text-base font-semibold text-white disabled:opacity-60';
const linkButton = 'min-h-12 text-sm font-medium text-slate-700 underline';

/** Shows `children(signOut)` to a signed-in parent and the sign-in forms to everyone else. */
export function AuthGate({ children }: { children: (signOut: () => Promise<void>) => ReactNode }) {
  const resetToken = new URLSearchParams(window.location.search).get('token');
  const [signedIn, setSignedIn] = useState<boolean>();
  const [mode, setMode] = useState<Mode>(resetToken ? 'reset' : 'signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function check() {
    try {
      const user = (await backend.auth.getSession()).data?.session?.user;
      // Every account gets its `parent` profile once, on first sign-in.
      if (user) await ensureProfile(user.id);
      setSignedIn(!!user);
    } catch {
      // Never leave the page on "Loading…": show the sign-in form and say why.
      setError("We couldn't reach Bol just now. Please check your connection.");
      setSignedIn(false);
    }
  }
  useEffect(() => {
    void check();
  }, []);

  async function signOut() {
    await backend.auth.signOut();
    setSignedIn(false);
  }

  const back = `${window.location.origin}${window.location.pathname}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if ((mode === 'signUp' || mode === 'reset') && password !== confirm)
      return setError('The two passwords are different.');
    setBusy(true);
    try {
      const res =
        mode === 'signIn'
          ? await backend.auth.signIn.email({ email, password })
          : mode === 'signUp'
            ? await backend.auth.signUp.email({
                email,
                password,
                name: email.split('@')[0],
                callbackURL: back,
              })
            : mode === 'forgot'
              ? await backend.auth.requestPasswordReset({ email, redirectTo: back })
              : await backend.auth.resetPassword({ token: resetToken!, newPassword: password });
      const err = (res as { error?: AuthError }).error;
      if (err) return setError(friendly(err));
      if (mode === 'signIn') return void (await check());
      if (mode === 'reset') {
        window.history.replaceState(null, '', back);
        setPassword('');
        setConfirm('');
        return setMode('signIn');
      }
      setMode('sent');
    } finally {
      setBusy(false);
    }
  }

  if (signedIn === undefined) return <p className="p-6 text-lg">Loading…</p>;
  if (signedIn) return <>{children(signOut)}</>;

  const titles: Record<Mode, string> = {
    signIn: 'Sign in to Bol',
    signUp: 'Create your Bol account',
    forgot: 'Reset your password',
    reset: 'Choose a new password',
    sent: 'Check your email',
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold text-slate-900">{titles[mode]}</h1>
      {mode === 'sent' ? (
        <>
          <p className="text-base text-slate-700">
            We sent a link to <strong>{email}</strong>. Open it on this device to continue.
          </p>
          <button className={linkButton} onClick={() => setMode('signIn')}>
            Back to sign in
          </button>
        </>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
          {mode !== 'reset' && (
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              Email
              <input
                className={input}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {mode !== 'forgot' && (
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              {mode === 'reset' ? 'New password' : 'Password'}
              <input
                className={input}
                type="password"
                autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {(mode === 'signUp' || mode === 'reset') && (
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              Confirm password
              <input
                className={input}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button className={button} disabled={busy}>
            {mode === 'signIn'
              ? 'Sign in'
              : mode === 'signUp'
                ? 'Create account'
                : mode === 'forgot'
                  ? 'Send reset link'
                  : 'Save password'}
          </button>
          <div className="flex justify-between gap-2">
            {mode === 'signIn' ? (
              <>
                <button type="button" className={linkButton} onClick={() => setMode('signUp')}>
                  Create account
                </button>
                <button type="button" className={linkButton} onClick={() => setMode('forgot')}>
                  Forgot password?
                </button>
              </>
            ) : (
              <button type="button" className={linkButton} onClick={() => setMode('signIn')}>
                Back to sign in
              </button>
            )}
          </div>
        </form>
      )}
    </main>
  );
}
