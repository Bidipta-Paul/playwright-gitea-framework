import { defineConfig, devices } from '@playwright/test';
import { config as env } from './src/utils/config';


/**
 * Week 1 config. This file grows every week:
 *   W2 — multiple projects/environments, global setup, storage-state auth, pre-environment config 
 *   W3 — sharding
 *   W5 — more browsers, visual snapshots
 *   W8 — CI reporters (blob + Allure), matrix-aware settings
 */
export default defineConfig({
  testDir: './tests',

  /* Run tests in files in parallel. Our tests must never depend on each other. */
  fullyParallel: true,

  /* Fail the build if someone left test.only in the code. */
  forbidOnly: env.name === 'ci',

  /* Retries exist to survive infrastructure noise, NOT to hide real flake.
     See docs/flake-policy.md (Week 5) — every retry that passes gets investigated. */
  retries: env.retries,

  /* One worker in CI for stable timings; local machines can use all cores. */
  workers: env.workers,

  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],

  /* Global timeouts — generous locally, tight enough to catch real hangs. */
  timeout: 30_000,
  expect: { timeout: 7_000 },

  use: {
    baseURL: env.baseURL,

    /* CI keeps the first-retry trace, which is the one that explains a flake.
       Locally, any failure is worth a trace because you're watching it happen. */
    trace: env.name === 'ci' ? 'on-first-retry' : 'retain-on-failure',

    video: 'retain-on-failure',
    screenshot: 'only-on-failure',

    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },

    projects: [
    /* Runs first, once, for the whole run. */
    { name: 'setup', testMatch: /.*\.setup\.ts$/ },

    {
      /* `local-chromium` or `ci-chromium`, so the HTML report says which
         environment produced it. Only ONE browser project exists per run, so
         `npx playwright test` with no --project does the right thing instead of
         running every environment twice.

         In W5 this becomes a .map over browsers:
           ...['chromium', 'firefox', 'webkit'].map(b => ({
             name: `${env.name}-${b}`, use: { ...devices[...] }, ...
           })) */
      name: `${env.name}-chromium`,
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
      /* Without this, auth.setup.ts also runs as an ordinary test and registers
         a second user for nothing. testDir is './tests' and the setup file
         lives under it — matching is opt-out, not opt-in. */
      testIgnore: /.*\.setup\.ts$/,
    },
  ],

});
