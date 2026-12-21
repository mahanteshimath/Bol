import { Link } from 'react-router-dom';

export default function Demo() {
  return (
    <main className="mx-auto max-w-xl p-6">
      <p className="rounded-xl bg-amber-100 p-4 text-amber-900">
        This is a demo with sample data. Sign in to build your child&apos;s own board.
      </p>
      <h1 className="mt-6 text-3xl font-bold">Arjun&apos;s board</h1>
      <p className="mt-2 text-slate-700">The demo board arrives in Step 5.</p>
      <Link to="/" className="mt-6 inline-block underline">
        Back
      </Link>
    </main>
  );
}
