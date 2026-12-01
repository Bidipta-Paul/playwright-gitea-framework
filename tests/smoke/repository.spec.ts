import { test, expect } from '@fixtures/auth.fixture';
import { newUser, newRepoName } from '../../src/utils/test-data';
import { RepoPage } from '../../src/pages/RepoPage';
import { step } from '../../src/utils/steps';

/**
 * Smoke: the core product flow — a user creates a repository and can see it.
 *
 * The session arrives from the `authenticatedPage` fixture: the setup project
 * registers ONE user per run, and every authenticated test loads that saved
 * storage state instead of filling the registration form again.
 *
 * Measured on this machine (Gitea 28.3.0, Dec 2026): registration cost 2.8s
 * inside every authenticated test before; the setup project now pays 2.3s once
 * for the whole run.
 *
 * The repo NAME is still unique per test (`newRepoName`), and that split is
 * deliberate: the ACCOUNT is shared per run and only read from, the RESOURCES
 * are unique per test and written to. See docs/test-data.md.
 *
 * ─── READ THE ORDER, NOT JUST THE LINES ────────────────────────────────────
 * Every block below is wrapped in `step(page, ...)`, which prints where the
 * browser is standing before and after it. Run it and watch the terminal:
 *
 *   npm run test:smoke -- tests/smoke/repository.spec.ts
 *
 * The rule the earlier failure taught: a `toHaveURL` assertion checks where the
 * browser is RIGHT NOW. So it must sit immediately after the action that put it
 * there, and before any later `goto`. Step 4 asserts; step 5 navigates away.
 * Swap those two and the test fails — not because either line is wrong, but
 * because the order is.
 */
test('a user can create a repository and see it listed', async ({ authenticatedPage: page, authUser: user }) => {   // rename on destructure: the body below is untouched
  const repoName = newRepoName('qa-smoke');

  /* ─── THE SAME FLOW, WRITTEN INLINE (kept for reference) ───────────────────
     This is what the test looked like before SignupPage/RepoPage existed.
     Worth re-reading next to the version below: identical actions, but every
     locator is hard-coded into the test. Change one label in Gitea's UI and you
     edit it in every test that touches these screens — that is the cost the
     page objects remove.

  await page.goto('/user/sign_up');
  await page.getByLabel('Username').fill(user.username);
  await page.getByLabel('Email Address').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByLabel('Confirm Password').fill(user.password);
  await page.getByRole('button', { name: 'Register Account' }).click();
  await expect(page.getByRole('link', { name: 'Sign In' })).toBeHidden();

  await page.goto('/repo/create');
  await page.getByLabel('Repository Name').fill(repoName);
  await page.getByRole('button', { name: 'Create Repository' }).click();
  ─────────────────────────────────────────────────────────────────────────── */

  /* ─── THE ARRANGE STEP THIS FIXTURE REPLACED (kept for reference) ──────────
     Before src/fixtures/auth.fixture.ts existed, every authenticated test began
     here: goto the form, four fills, a submit, and an assertion. 2.8s, paid per
     test. It now happens once per run in tests/setup/auth.setup.ts.

     The assertion is worth remembering on its own: Gitea signs you in on
     register, so the Sign In link DISAPPEARING is the proof of authentication —
     cheaper and less brittle than reading the avatar menu. auth.setup.ts uses
     exactly that check, three times.
  // --- arrange: a fresh, signed-in user -------------------------------------
  const signupPage = new SignupPage(page);
  await step(page, 'register a brand-new user', async () => {
    await signupPage.gotoAndRegister(user);
       //Gitea signs you in on register, so the Sign In link disappearing is our
       //proof we are authenticated — cheaper and less brittle than reading the
       //avatar menu. 
    await expect(signupPage.signInLink).toBeHidden();
  });
    ─────────────────────────────────────────────────────────────────────────── */

  // --- act: create a repository ---------------------------------------------
  const repoPage = new RepoPage(page);
  await step(page, 'open the create-repository form', async () => {
    await repoPage.gotoCreate();
  });

  await step(page, 'submit the form', async () => {
    await repoPage.create(repoName);
  });

  // --- assert: we land on the new repo... -----------------------------------
  await step(page, 'we are now ON the new repo page', async () => {
    /* MUST be here. At this instant the browser sits on the repo Gitea just
       created. One `goto` later, this is no longer true. */
    await expect(page).toHaveURL(`/${user.username}/${repoName}`);
    await expect(repoPage.repoLink(repoName)).toBeVisible();
  });

  // --- ...and it is listed on the profile -----------------------------------
  await step(page, 'the repo is listed on the user profile', async () => {
    await repoPage.gotoUserRepos(user.username);
    await expect(repoPage.repoLink(repoName)).toBeVisible();
  });
});

/**
 * The cheap test.
 *
 * Writing this before the fixture existed would have meant a fifth inline
 * registration. Now it costs one destructure. That is the real argument for
 * storage state, and it is a better interview answer than the seconds: it isn't
 * that the suite got faster, it's that authenticated tests stopped being
 * expensive to write — so you write the ones you should.
 */
test('a user can create two repositories and see both listed', async ({
  authenticatedPage: page,
  authUser: user,
}) => {
  const first = newRepoName('qa-multi-a');
  const second = newRepoName('qa-multi-b');
  const repoPage = new RepoPage(page);

  /* No step() wrapper here, on purpose. steps.ts says it is a debugging aid for
     when ORDER is the suspect — and this flow's order is already understood and
     proven by the test above. Wrapping every block out of habit is how an HTML
     report fills with noise that nobody reads. */
  for (const name of [first, second]) {
    await repoPage.gotoCreate();
    await repoPage.create(name);
    await expect(page).toHaveURL(`/${user.username}/${name}`);
  }

  /* This runs in parallel with the test above, under the SAME account, and is
     still safe — because it only asserts its own two repo names are present, not
     that the list has a particular length. A `toHaveCount` here would couple the
     two tests instantly, and that is the line the test-data strategy draws. */
  await repoPage.gotoUserRepos(user.username);
  await expect(repoPage.repoLink(first)).toBeVisible();
  await expect(repoPage.repoLink(second)).toBeVisible();
});

