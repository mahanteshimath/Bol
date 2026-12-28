import { NavLink, Outlet } from 'react-router-dom';
import { WakeBanner } from '../components/WakeBanner';
import { OfflineBadge } from '../components/OfflineBadge';
import { Walkthrough } from '../components/Walkthrough';
import { FROM_CAREGIVER } from '../features/board/hints';
import { clearDevice } from '../lib/db';
import { flushUsage } from '../lib/sync';
import { AuthGate } from './AuthGate';

const links = [
  { to: '/app', label: 'Home', end: true },
  { to: '/app/board', label: 'Board' },
  { to: '/app/report', label: 'Report' },
  { to: '/app/shared', label: 'Shared' },
  { to: '/app/settings', label: 'Settings' },
];

export default function AppLayout() {
  return (
    <AuthGate>
      {(signOut) => (
        <div className="min-h-dvh flex flex-col">
          <nav className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
            <span className="mr-auto text-xl font-bold text-slate-900">Bol</span>
            <OfflineBadge />
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                state={FROM_CAREGIVER}
                end={l.end}
                className={({ isActive }) =>
                  `inline-flex min-h-12 items-center rounded-lg px-3 text-base font-medium ${isActive ? 'bg-slate-900 text-white' : 'text-slate-700'}`
                }
              >
                {l.label}
              </NavLink>
            ))}
            <button
              // Send the taps still waiting, then remove the device copy: it belongs to this parent.
              onClick={() => void flushUsage().then(clearDevice).finally(signOut)}
              className="min-h-12 rounded-lg px-3 text-base text-slate-700"
            >
              Sign out
            </button>
          </nav>
          <main className="flex-1 p-4">
            <WakeBanner />
            <Walkthrough />
            <Outlet />
          </main>
        </div>
      )}
    </AuthGate>
  );
}
