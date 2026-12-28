import { expect, test } from '@playwright/test';

test.describe('Privacy policy', () => {
    // what is saved in the browser (the app saves an empty token when it starts)
    const saved = (page) => page.evaluate(async () => ({
        local: localStorage.getItem('github-api-token') || null, session: sessionStorage.getItem('key'), cookie: document.cookie,
        caches: await caches.keys(), databases: (await indexedDB.databases()).map(database => database.name),
    }));

    test('Remove all cookies erases what is saved in the browser, after a confirmation', async ({ page }) => {
        await page.goto('/privacy-policy');
        await page.evaluate(async () => {
            localStorage.setItem('github-api-token', 'secret');
            sessionStorage.setItem('key', 'secret');
            document.cookie = 'name=value; path=/';
            await caches.open('models');
            await new Promise<void>(resolve => {
                const request = indexedDB.open('database');
                request.onsuccess = () => { request.result.close(); resolve(); };
            });
        });
        const everything = { local: 'secret', session: 'secret', cookie: 'name=value', caches: ['models'], databases: ['database'] };
        const button = page.getByRole('button', { name: 'Remove all cookies' });
        const dialog = page.getByRole('dialog').filter({ hasText: 'will be erased' });

        await button.click();
        await dialog.getByRole('button', { name: /cancel|no/i }).click();
        await expect(dialog).toBeHidden();
        expect(await saved(page)).toEqual(everything);

        await button.click();
        await dialog.getByRole('button', { name: /confirm|ok|yes/i }).click();
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible({ timeout: 15000 });
        expect(await saved(page)).toEqual({ local: null, session: null, cookie: '', caches: [], databases: [] });
    });

    test("an added operation can be undone before the notice is accepted", async ({ page }) => {
        await page.goto('/');
        const notice = page.getByTestId('PrivacyNotice'), items = page.locator('.ingredient-item');
        await expect(notice).toBeVisible({ timeout: 15000 });
        const undo = page.getByTestId('TopBar-undo');
        await expect(undo).toHaveAttribute('title', 'Nothing to undo');
        await page.locator('#OperationsDetail-search').click();
        await page.keyboard.type('union');
        await expect(page.locator('.operations-list [data-operation]').first()).toHaveText(/^Union/);
        await page.keyboard.press('Enter');
        await expect(items).toHaveCount(1);
        await page.keyboard.press('Escape');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(items).toHaveCount(0);
        await expect(page.getByTestId('UndoNotice')).toContainText('Undone: added #1. Union');
        await expect(undo).toHaveAttribute('aria-disabled', 'true');
        await page.getByTestId('TopBar-redo').click();
        await expect(items).toHaveCount(1);
        await expect(notice).toBeVisible();
    });

    test("the pages to read have the logo, that goes to the app", async ({ page }) => {
        for (const [path, title] of [['/docs', 'Documentation'], ['/privacy-policy', 'Privacy policy']]) {
            await page.goto(path);
            await expect(page).toHaveTitle(`${title} - ASP Chef`);
            await expect(page.locator('main')).toHaveCSS('max-width', '832px');
            await page.getByRole('banner').getByRole('link', { name: 'ASP Chef' }).click();
            await expect(page.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
        }
    });

    test("the page is formatted", async ({ page }) => {     // it is written in Markdown
        await page.goto('/privacy-policy');
        await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible({ timeout: 15000 });
        await expect(page.locator('li strong', { hasText: /^Cookies$/ })).toHaveCount(1);
        await expect(page.getByRole('link', { name: 'Privacy Policy Template' })).toBeVisible();
    });
});
