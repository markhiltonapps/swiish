import { Component, type CSSProperties, type ReactNode } from 'react';
import { isStaleBuildError, reloadForNewVersion } from '../lib/recover';

interface State {
  error: unknown;
  diagnostics: string;
}

/**
 * Last line of defence: without this, any error while rendering leaves a blank white page.
 * A page from an older version that can't find its files reloads itself once; anything else
 * shows a short message with a Reload button and details to send to support.
 * Styled inline on purpose: it must look right even when the style file failed to load.
 */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, diagnostics: '' };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    if (isStaleBuildError(error) && reloadForNewVersion()) return;
    void collectDiagnostics(error).then((diagnostics) => this.setState({ diagnostics }));
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={styles.page}>
        <div style={styles.box}>
          <h1 style={styles.h1}>Something went wrong</h1>
          <p style={styles.p}>The app may have just been updated. Reloading usually fixes it.</p>
          <button onClick={() => window.location.reload()} style={styles.button}>
            Reload
          </button>
          <p style={{ margin: '16px 0 0' }}>
            <a href="/app" style={styles.link}>
              Go to the app home
            </a>
          </p>
          {this.state.diagnostics && (
            <>
              <p style={{ ...styles.p, fontSize: 13, margin: '28px 0 6px' }}>If this keeps happening, send a screenshot of this:</p>
              <pre style={styles.pre}>{this.state.diagnostics}</pre>
            </>
          )}
        </div>
      </div>
    );
  }
}

/** What failed and in which browser, plus whether the style file loads as CSS. */
async function collectDiagnostics(error: unknown): Promise<string> {
  const lines = [error instanceof Error ? `${error.name}: ${error.message}` : String(error)];
  const css = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="/assets/"]');
  if (css) {
    try {
      const res = await fetch(css.href);
      lines.push(`styles: ${res.status} ${res.headers.get('content-type') ?? '?'} ${new URL(css.href).pathname}`);
    } catch (err) {
      lines.push(`styles: ${String(err)}`);
    }
  }
  lines.push(`browser: ${navigator.userAgent}`);
  return lines.join('\n').slice(0, 1200);
}

const styles: Record<string, CSSProperties> = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    background: '#f1f5f9',
    color: '#0f172a',
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    textAlign: 'center',
  },
  box: { maxWidth: 380, width: '100%' },
  h1: { fontSize: 22, fontWeight: 700, margin: '0 0 8px' },
  p: { color: '#475569', margin: '0 0 20px', lineHeight: 1.5 },
  button: {
    border: 0,
    borderRadius: 12,
    background: '#0f172a',
    color: '#fff',
    padding: '12px 22px',
    fontSize: 16,
    fontWeight: 600,
    cursor: 'pointer',
  },
  link: { color: '#475569', fontSize: 14 },
  pre: {
    textAlign: 'left',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 10,
    padding: 10,
    fontSize: 11,
    color: '#334155',
    margin: 0,
  },
};
