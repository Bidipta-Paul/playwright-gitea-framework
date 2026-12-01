import { test, expect } from '@fixtures/auth.fixture';

/**
 * Smoke: the reused storage state is a genuinely authenticated session.
 *
 * ─── WHY /user/settings IS THE RIGHT PAGE FOR THIS ────────────────────────
 * Probed against Gitea 28.3.0 — an anonymous GET of /user/settings returns:
 *     303  ->  /user/login?redirect_to=%2Fuser%2Fsettings
 *
 * So "we are still on /user/settings after the navigation" is not a soft smoke
 * assertion, it is the proof. If the storage state failed to load, had expired,
 * or were silently empty, this test lands on the login page and fails on the
 * URL. Far sharper than asserting that something merely renders.
 *
 * The second assertion then proves it is OUR session rather than just any
 * session: the form comes back pre-filled with this account's own username.
 */
test('a signed-in user sees their own account settings', async ({
  authenticatedPage: page,
  authUser: user,
}) => {
  await page.goto('/user/settings');

  // An anonymous context would have been redirected away by now.
  await expect(page).toHaveURL(/\/user\/settings$/);

  /* The <label for="username"> wraps two hidden <span> hints, which are
     display:none and therefore excluded from the accessible name — so it
     computes to exactly "Username". Verified, not assumed. */
  await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue(user.username);
});
