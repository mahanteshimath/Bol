import '../lib/amplify';
import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import { NavLink, Outlet } from 'react-router-dom';
import { OfflineBadge } from '../components/OfflineBadge';
import { clearDevice } from '../lib/db';

const links = [
  { to: '/app', label: 'Home', end: true },
  { to: '/app/board', label: 'Board' },
  { to: '/app/report', label: 'Report' },
  { to: '/app/shared', label: 'Shared' },
  { to: '/app/settings', label: 'Settings' },
];

export default function AppLayout() {
  return (
    <Authenticator>
      {({ signOut }) => (
        <div className="min-h-dvh flex flex-col">
          <nav className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
            <span className="mr-auto text-xl font-bold text-slate-900">Bol</span>
            <OfflineBadge />
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-slate-900 text-white' : 'text-slate-700'}`
                }
              >
                {l.label}
              </NavLink>
            ))}
            <button
              // The device copy of the board belongs to this parent: remove it before signing out.
              onClick={() => void clearDevice().finally(signOut)}
              className="rounded-lg px-3 py-2 text-sm text-slate-700"
            >
              Sign out
            </button>
          </nav>
          <main className="flex-1 p-4">
            <Outlet />
          </main>
        </div>
      )}
    </Authenticator>
  );
}
