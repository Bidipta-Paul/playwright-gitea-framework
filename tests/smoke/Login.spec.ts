import { test, expect } from '@playwright/test';
import { EXISTING_USER } from '../../src/utils/test-data';
import { LoginPage } from '../../src/pages/LoginPage';  

test('User can login with valid username and password', async ({ page }) => {

    const loginPage = new LoginPage(page);
    await loginPage.LoggedIn();

    await expect(page.getByRole('link', { name: 'Sign In' })).toBeHidden();
    await expect(page.getByRole('main', { name: 'bidipta - Dashboard' }).getByRole('img', { name: 'bidipta' })).toBeVisible();
})