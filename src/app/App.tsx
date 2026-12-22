import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Landing from '../features/landing/Landing';
import ParentHome from '../features/parent/ParentHome';
import Report from '../features/report/Report';
import Settings from '../features/settings/Settings';

const AppLayout = lazy(() => import('./AppLayout'));
const Board = lazy(() => import('../features/board/Board'));
const EditBoard = lazy(() => import('../features/board/EditBoard'));
const Snap = lazy(() => import('../features/board/Snap'));
const Demo = lazy(() => import('../features/demo/Demo'));
const DemoBoard = lazy(() => import('../features/demo/DemoBoard'));
const DemoScene = lazy(() => import('../features/demo/DemoScene'));
const DemoReport = lazy(() => import('../features/demo/DemoReport'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p className="p-6 text-lg">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/demo" element={<Demo />}>
            <Route index element={<DemoBoard />} />
            <Route path="snap" element={<DemoScene />} />
            <Route path="report" element={<DemoReport />} />
          </Route>
          {/* Child mode sits outside sign-in so it opens offline from the device copy. */}
          <Route path="/app/board" element={<Board />} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<ParentHome />} />
            <Route path="edit" element={<EditBoard />} />
            <Route path="snap" element={<Snap />} />
            <Route path="report" element={<Report />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
