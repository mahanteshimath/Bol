import { Component, type ReactNode } from 'react';

/** Last line of defence: a crash shows a calm message instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="mx-auto max-w-xl space-y-4 p-6 text-center">
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="text-lg">Your board is safe. Reloading usually fixes this.</p>
        <button
          onClick={() => window.location.reload()}
          className="min-h-12 rounded-2xl bg-slate-900 px-6 py-3 text-lg font-semibold text-white"
        >
          Reload
        </button>
      </main>
    );
  }
}
