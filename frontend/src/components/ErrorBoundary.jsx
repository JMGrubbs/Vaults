import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-center text-slate-200">
          <section className="max-w-md border border-white/10 bg-slate-900 p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-300">Unexpected error</p>
            <h1 className="mt-3 text-2xl font-semibold text-white">The page could not be displayed</h1>
            <p className="mt-3 text-sm leading-6 text-slate-400">Reload the page to try again. Your account session remains protected.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-6 bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-400">Reload page</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
