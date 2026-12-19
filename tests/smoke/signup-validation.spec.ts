import { test, expect, type Page} from '@playwright/test';
import { SignupPage, type SignupFormInput } from '@pages/SignupPage';
import {newUser, type TestUser} from '@utils/test-data';


/** This is the substantive gap. 
 * The file has no top-level block saying what it is or why the loop is outside test() — which is the entire lesson of B1 and the interview question. 
 * Right now that reasoning exists only in this chat. 
 * Cover: a loop inside one test stops at the first failure, hides the rest, reports one row, 
 * retries all five to reach the one that flaked, and can't be sharded. '
 **/

interface InvalidSignupCase {
  /** Completes the sentence in the test title, so the report reads without a trace. */
  readonly name: string;

  /** The field(s) to break. Everything else comes from a valid `newUser()`. */
  readonly arrange: (page: Page) => Promise<Partial<SignupFormInput>>;
  
  /** Gitea's own wording, asserted as a substring. */
  readonly expectedError: string;
}

 /**
 * Registers a throwaway user through the UI and hands it back, signed out again.
 *
 * Each duplicate case calls this itself rather than sharing one user from
 * `beforeAll`, because `test-data.ts` sets the rule that every test makes its
 * own data — and that rule is what makes `fullyParallel: true` safe.
 */
 async function seedExistingUser(page: Page): Promise<TestUser> {
    const existing = newUser();
    const signupPage = new SignupPage(page);

    await signupPage.gotoAndRegister(existing);

    // Prove the collision target really exists. Without this, a failed seed would
    // make the duplicate test fail with a confusing message about the wrong error
    // string, instead of saying "the user was never created".
    await expect(page).toHaveURL(/\/(\?|$)/);

    // Registration signs you in. The real attempt must be made as an anonymous
    // visitor, so the session has to go.
    await page.context().clearCookies();

    return existing;
}

/**
 * Gitea 28.3.0's actual UI copy. These strings are coupled to the app's wording
 * and locale — an upgrade that rephrases a message breaks these tests.
 *
 * That is a deliberate trade. Asserting the message is what proves the user was
 * told WHICH field was wrong; a test that only checked "some error appeared"
 * would pass even if Gitea showed the wrong one. Each string is trimmed to the
 * shortest distinctive prefix to blunt the maintenance cost.
 */ 

const invalidSignupCases: readonly InvalidSignupCase[] = [
  {
    name: 'username contains illegal characters',
    arrange: async () => ({ username: 'qa user!' }),
    expectedError: 'Username can only contain alphanumeric characters',
  },
  {
    name: 'confirmation password does not match',
    // Only the confirm field. `password` stays valid, so this isolates the
    // mismatch from any password-strength rule.
    arrange: async () => ({ confirmPassword: 'DifferentPassw0rd!2026' }),
    expectedError: 'The passwords do not match.', // the error shows up if we change the message to 'This is definitely wrong'.
  },
  {
    name: 'password is shorter than the minimum',
    // Only `password`. SignupPage defaults confirmPassword to it, so the two
    // still MATCH and we get the length error rather than a mismatch error.
    // 'Ab1!' has mixed case, a digit and a symbol, so it fails on length alone.
    arrange: async () => ({ password: 'Ab1!' }),
    expectedError: 'Password length cannot be less than 8 characters.',
  },
  
  {
    name: 'username is already taken',
    arrange: async (page) => ({ username: (await seedExistingUser(page)).username }),
    expectedError: 'The username is already taken.',
  },
  {
    name: 'email address is already used',
    arrange: async (page) => ({ email: (await seedExistingUser(page)).email }),
    expectedError: 'The email address is already used.',
  },
];

for (const invalidCase of invalidSignupCases) {
  test(`signup is rejected when the ${invalidCase.name}`, async ({ page }) => {
    const signupPage = new SignupPage(page);
    const overrides = await invalidCase.arrange(page);
    const input: SignupFormInput = { ...newUser(), ...overrides };

    await signupPage.gotoAndRegister(input);

    await expect(signupPage.errorMessage).toContainText(invalidCase.expectedError);
    await expect(page).toHaveURL(/\/user\/sign_up/);
  });
   
}