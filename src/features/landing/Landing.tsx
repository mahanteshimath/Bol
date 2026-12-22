import { Link, useSearchParams } from 'react-router-dom';

export default function Landing() {
  const [params] = useSearchParams();
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 p-6 text-center">
      {params.has('deleted') && (
        <p role="status" className="w-full rounded-2xl bg-emerald-50 p-4 text-lg text-emerald-900">
          Everything was deleted, including your sign-in.
        </p>
      )}
      <h1 className="text-5xl font-bold text-slate-900">Bol</h1>
      <p className="text-xl text-slate-700">
        A talking board built from the world of the person you care for, child or adult: their
        things, in your voice.
      </p>
      <Link
        to="/demo"
        className="w-full rounded-2xl bg-slate-900 px-6 py-5 text-2xl font-semibold text-white"
      >
        Try the demo
      </Link>
      <Link to="/app" className="text-lg font-medium text-slate-900 underline">
        Sign in
      </Link>
      <p className="text-sm text-slate-600">
        A communication tool for families.{' '}
        <Link to="/privacy" className="underline">
          Privacy
        </Link>
      </p>
    </main>
  );
}
