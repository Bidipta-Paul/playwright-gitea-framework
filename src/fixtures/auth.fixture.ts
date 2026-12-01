import { test as base, type Page } from '@playwright/test';
import fs from 'node:fs';
import { AUTH_STATE_FILE, AUTH_USER_FILE } from '@utils/paths';
import { type TestUser } from '@utils/test-data';

/**
 * Custom fixtures: a page that is ALREADY signed in.
 *
 * ─── THE TWO GENERICS ON base.extend ──────────────────────────────────────
 * extend<TestFixtures, WorkerFixtures>. The first set is torn down and rebuilt
 * for every test; the second is built once per worker PROCESS and shared by
 * every test that worker runs. Reading a small JSON file is cheap either way -
 * authUser sits at worker scope so the distinction is in front of you, because
 * "what scope is that fixture, and why?" is a standard Playwright interview
 * question and the answer has to be fluent.
 *
 * A worker fixture is declared as a TUPLE: [fn, { scope: 'worker' }].
 * A test fixture is just the function. Get that wrong and the error message is
 * unhelpful, so it is worth recognising by sight.
 *
 * ─── WHY THE CONTEXT IS BUILT HERE AND NOT IN config.use ──────────────────
 * Setting `storageState` globally in playwright.config.ts would sign in EVERY
 * test, which breaks the two specs whose whole job is to start anonymous:
 * signup.spec.ts and login.spec.ts. Building the context inside the fixture
 * means authentication is opt-in per test - a test gets it by asking for
 * `authenticatedPage`, and gets the plain anonymous `page` otherwise.
 */
type TestFixtures = {
  /** A fresh browser context per test, born holding the saved session. */
  authenticatedPage: Page;
};

type WorkerFixtures = {
  /** Who that session belongs to. Tests need it to build profile URLs. */
  authUser: TestUser;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  authUser: [
    async ({}, use) => {
      if (!fs.existsSync(AUTH_USER_FILE)) {
        throw new Error(
          `No saved auth user at ${AUTH_USER_FILE}.\n` +
                    `The 'setup' project writes it. If you passed an explicit --project you ` +
          `may have skipped that dependency — drop the flag and let the config resolve it.`,
        );
      }
      const user = JSON.parse(fs.readFileSync(AUTH_USER_FILE, 'utf8')) as TestUser;
      await use(user);
    },
    { scope: 'worker' },
  ],

  authenticatedPage: async ({ browser }, use) => {
    if (!fs.existsSync(AUTH_STATE_FILE)) {
      throw new Error(
        `No saved storage state at ${AUTH_STATE_FILE}. See the 'setup' project.`,
      );
    }

    /* NOT the built-in `page` with cookies bolted on afterwards: the context is
       born with its storage state, so the very first navigation is already
       authenticated. There is no signed-out moment for a test to race. */
    const context = await browser.newContext({ storageState: AUTH_STATE_FILE });
    const page = await context.newPage();

    /* Everything before `use` is setup, everything after is teardown, and the
       test body runs inside this await. Drop the await and teardown fires while
       the test is still using the page - which surfaces as "Target page, context
       or browser has been closed" somewhere that looks unrelated. This is the
       W2 TypeScript self-check with real stakes.

       Forget context.close() and the suite still passes, then gets slower every
       run as contexts pile up. A fixture that leaks is the quiet kind of bug. */
    await use(page);

    await context.close();
  },
});

/* Re-exported so a spec needs one import line, and so nobody can accidentally
   mix the plain `test` from @playwright/test with this one in the same file -
   which would silently give that file no fixtures at all. */
export { expect } from '@playwright/test';
