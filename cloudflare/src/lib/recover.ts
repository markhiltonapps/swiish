// After a new version is deployed, a page that was already open (or an iPhone home-screen app
// resumed from where it was left) still asks for the old version's code files, which no longer
// exist. Reloading fetches the current version. Guarded so it can never loop.

const KEY = 'reloaded-for-new-version';

/** True for errors that mean "this page's code files are gone": the page is from an older version. */
export function isStaleBuildError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|module script.*MIME type/i.test(
    msg,
  );
}

/** Reload once to pick up the new version. Returns false if we already tried in the last minute. */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Storage blocked (private browsing): still reload, the browser's own cache rules prevent loops.
  }
  window.location.reload();
  return true;
}

// Vite fires this when a page's code file can't be loaded.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault();
});
