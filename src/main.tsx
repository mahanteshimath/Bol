import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { reloadForNewVersion } from './lib/update';
import './styles/index.css';

window.addEventListener('vite:preloadError', (e) => reloadForNewVersion(e));

// An emailed verification link returns to the site's root with a one-time code: the backend client
// exchanges it and opens the page the link named. Loaded only then, so the landing page stays light.
if (window.location.pathname === '/' && new URLSearchParams(window.location.search).has('code'))
  void import('./lib/backend');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
