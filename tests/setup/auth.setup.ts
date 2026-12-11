import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import { SignupPage } from '@pages/SignupPage';
import { LoginPage } from '@pages/LoginPage';
import { newUser } from '@utils/test-data';
import { AUTH_DIR, AUTH_STATE_FILE, AUTH_USER_FILE } from '@utils/paths';

/**
 * Runs ONCE per run, before every other project (see `dependencies: ['setup']`
 * in playwright.config.ts). It is a normal Playwright test file - the only thing
 * that makes it special is that a project named `setup` is the only project that
 * matches it.
 *
 * ─── WHY A SETUP PROJECT AND NOT A WORKER FIXTURE ─────────────────────────
 * A worker-scoped fixture would register one user per *worker*. With
 * fullyParallel and workers = cores, three authenticated tests can land on three
 * workers and you are back to three registrations - the saving evaporates and
 * you would never notice, because the suite still passes. A setup project runs
 * once for the whole run no matter how Playwright shards it. Know both; this is
 * the trade-off to name out loud in an interview.
 */

setup('create the run-scoped user and save its signed-in state', async ({ page, context }) => {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  const user = newUser();

  // 1. the account has to exist before anyone can log into it.
  const signupPage = new SignupPage(page);
  await signupPage.gotoAndRegister(user);
  await expect(signupPage.signInLink).toBeHidden();

  // 2. throw away the free session registration just handed us...
  await context.clearCookies();
  await page.goto('/');
  await expect(signupPage.signInLink).toBeVisible();   // proof we are really signed out

  // 3. ...and earn one through the login form instead, so the state we freeze
  //    is a product of the path real users take.
  const loginPage = new LoginPage(page);
  await loginPage.gotoAndLogin(user);
  await expect(signupPage.signInLink).toBeHidden();

  // 4. freeze the cookie jar to disk. Everything downstream just loads this.
  await context.storageState({ path: AUTH_STATE_FILE });
  fs.writeFileSync(AUTH_USER_FILE, JSON.stringify(user, null, 2));
});