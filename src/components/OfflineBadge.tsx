import { useOnline } from '../hooks/useOnline';

export function OfflineBadge() {
  const online = useOnline();
  if (online) return null;
  return (
    <span
      role="status"
      className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900"
    >
      Offline — everything still works
    </span>
  );
}
