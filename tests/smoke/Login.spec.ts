
import { test, expect } from '@playwright/test';
import { newUser } from '../../src/utils/test-data';
import { SignupPage } from '../../src/pages/SignupPage';
import { LoginPage } from '../../src/pages/LoginPage';

test('User can login with valid username and password', async ({ page }) => {

    const user = newUser();

  // --- arrange: the account has to exist before anyone can log into it ------
    const signupPage = new SignupPage(page);
    await signupPage.gotoAndRegister(user);
    await expect(signupPage.signInLink).toBeHidden();
    await page.context().clearCookies(); 
    await page.goto('/');

    const loginPage = new LoginPage(page);
    await loginPage.gotoAndLogin(user);

    await expect(signupPage.signInLink).toBeHidden();
  await expect(page).toHaveURL(/\/(\?|$)/);
})
