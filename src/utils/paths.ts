import path from 'node:path';

/**
 * Repo-root-relative paths for the saved auth artifacts.
 *
 * Resolved from __dirname, not process.cwd(), on purpose: cwd is wherever you
 * happened to type `npx playwright test` from, so a cwd-relative path silently
 * writes the state file into the wrong folder when you run from a parent dir.
 */
const ROOT = path.resolve(__dirname, '..', '..');


export const AUTH_DIR = path.join(ROOT, '.auth');

/** Playwright's own storageState format: cookies + per-origin localStorage. */
export const AUTH_STATE_FILE = path.join(AUTH_DIR, 'storage-state.json');

/** Our own sidecar. storageState has no idea *who* the session belongs to, and
    tests need the username to build profile URLs. */
export const AUTH_USER_FILE = path.join(AUTH_DIR, 'user.json');