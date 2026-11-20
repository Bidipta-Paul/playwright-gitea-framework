import { type Locator, type Page } from '@playwright/test';
import { EXISTING_USER, TestUser } from '../utils/test-data'; 


export  class LoginPage{
    private readonly page: Page;
    private readonly usernameInput: Locator;
    private readonly passwordInput: Locator
    private readonly loginButton: Locator;

    constructor (page: Page){
        this.page = page;
        this.usernameInput = page.getByRole('textbox', { name: 'Username or Email Address *' });
        this.passwordInput = page.getByRole('textbox', { name: 'Password' });
        this.loginButton = page.getByRole('button', { name: 'Sign In' });

    }

    async goto(): Promise<void> {
        await this.page.goto('/user/login');
    } 

    async login(user: TestUser = EXISTING_USER) :Promise<void> {
        await this.usernameInput.fill(user.username);
        await this.passwordInput.fill(user.password);
        await this.loginButton.click();
    }
     
    async LoggedIn(user: TestUser = EXISTING_USER): Promise<void> {
        await this.goto();
        await this.login(user);
    }
}