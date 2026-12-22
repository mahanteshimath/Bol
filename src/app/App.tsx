import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Landing from '../features/landing/Landing';

const AppLayout = lazy(() => import('./AppLayout'));
const ParentHome = lazy(() => import('../features/parent/ParentHome'));
const Report = lazy(() => import('../features/report/Report'));
const Settings = lazy(() => import('../features/settings/Settings'));
const Shared = lazy(() => import('../features/shared/Shared'));
const Privacy = lazy(() => import('../features/privacy/Privacy'));
const AlexaLink = lazy(() => import('../features/alexa/AlexaLink'));
const Board = lazy(() => import('../features/board/Board'));
const EditBoard = lazy(() => import('../features/board/EditBoard'));
const Snap = lazy(() => import('../features/board/Snap'));
const DemoBoard = () => import('../features/demo/DemoBoard');
// The board chunk downloads alongside the demo shell instead of after its data.
const Demo = lazy(() => (void DemoBoard(), import('../features/demo/Demo')));
const DemoBoardPage = lazy(DemoBoard);
const DemoScene = lazy(() => import('../features/demo/DemoScene'));
const DemoReport = lazy(() => import('../features/demo/DemoReport'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p className="p-6 text-lg">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/demo" element={<Demo />}>
            <Route index element={<DemoBoardPage />} />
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
            <Route path="shared" element={<Shared />} />
          </Route>
          <Route path="/alexa/link" element={<AlexaLink />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
