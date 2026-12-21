import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Landing from '../features/landing/Landing';
import Demo from '../features/demo/Demo';
import ParentHome from '../features/parent/ParentHome';
import Board from '../features/board/Board';
import Report from '../features/report/Report';
import Settings from '../features/settings/Settings';

const AppLayout = lazy(() => import('./AppLayout'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p className="p-6 text-lg">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<ParentHome />} />
            <Route path="board" element={<Board />} />
            <Route path="report" element={<Report />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
