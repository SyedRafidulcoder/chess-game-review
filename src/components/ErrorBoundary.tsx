import { Component, type ReactNode } from 'react';

/** Shows a recovery screen instead of a blank page if the UI crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    const restart = () => {
      try { localStorage.removeItem('cr-last'); } catch { /* storage blocked */ }
      window.location.reload();
    };
    return (
      <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-lg font-bold">Something went wrong</h1>
        <p className="text-sm text-[#9a968f]">Your saved games and settings are kept.</p>
        <button onClick={restart} className="rounded-lg bg-[#81b64c] px-4 py-2 text-sm font-bold text-[#141d0b]">Restart</button>
      </div>
    );
  }
}
