import { Component, type ReactNode } from 'react';
import { isStaleBuildError, reloadForNewVersion } from '../lib/recover';

/**
 * Last line of defence: without this, any error while rendering leaves a blank white page.
 * A page from an older version that can't find its files reloads itself once; anything else
 * shows a short message with a Reload button.
 */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (isStaleBuildError(error)) reloadForNewVersion();
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6 text-center text-slate-900">
        <div className="max-w-sm space-y-4">
          <h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="text-slate-600">The app may have just been updated. Reloading usually fixes it.</p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white"
          >
            Reload
          </button>
          <p>
            <a href="/app" className="text-sm font-medium text-slate-600 underline">
              Go to the app home
            </a>
          </p>
        </div>
      </div>
    );
  }
}
