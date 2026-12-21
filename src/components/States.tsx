export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p role="status" className="p-6 text-center text-lg text-slate-600">
      {label}
    </p>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md rounded-2xl bg-red-50 p-6 text-center">
      <p className="text-lg text-red-900">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 min-h-12 rounded-xl bg-red-900 px-6 text-lg font-semibold text-white"
        >
          Try again
        </button>
      )}
    </div>
  );
}
