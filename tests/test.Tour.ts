import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * The welcome of the first visit, and the guided tour.
 */

test.describe("Tour", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, path = '/') {
        await page.goto(path);
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible({ timeout: 15000 });
    }

    async function accept_privacy_policy(page) {
        await page.getByRole('button', { name: 'Accept and close' }).click();
    }

    test("the tour cooks a recipe, that is left to the user", async ({ page }) => {
        await open(page);
        const notice = page.getByTestId('PrivacyNotice');
        await expect(notice).toBeVisible();
        expect((await notice.boundingBox())!.height).toBeLessThan(80);      // the page is not covered, and can be used
        await page.getByRole('button', { name: 'Take the tour' }).click();
        await expect(page.getByTestId('Welcome')).toBeHidden();
        await expect(notice).toBeHidden();      // it is back after the tour

        const tour = page.getByTestId('Tour');
        for (const title of ['The input', 'The operations', 'The recipe', 'The output', 'Between ingredients', 'More ingredients', 'Several at once']) {
            await expect(tour.getByRole('heading')).toHaveText(title);
            if (title === 'The output') {
                await expect(page.getByTestId('OutputPanel-textarea')).toContainText(/color\(puglia,(tomato|gold|skyblue)\)/, { timeout: 15000 });
            }
            if (title === 'More ingredients') {
                await expect(page.getByTestId('Operation').nth(2).locator('canvas')).toBeInViewport({ ratio: 0.9, timeout: 15000 });
            }
            await tour.getByRole('button', { name: 'Next' }).click();
        }
        // back and forth: the ingredients are not added again
        await tour.getByRole('button', { name: 'Back' }).click();
        await expect(tour.getByRole('heading')).toHaveText('Several at once');
        await page.locator('.ingredient-header h5').nth(1).click();
        await page.locator('.ingredient-header h5').nth(2).click({ modifiers: ['Shift'] });
        await expect(page.getByTestId('SelectionBar')).toContainText('2 selected');
        await tour.getByRole('button', { name: 'Next' }).click();
        await tour.getByRole('button', { name: 'Start cooking' }).click();
        await expect(tour).toBeHidden();
        await accept_privacy_policy(page);
        await expect(notice).toBeHidden();
        await expect(page.getByTestId('Operation')).toHaveCount(3);

        await page.waitForTimeout(300);     // the URL is updated after a short delay
        await page.reload();
        await expect(page.getByTestId('Operation')).toHaveCount(3, { timeout: 15000 });
        await expect(tour).toBeHidden();
    });

    test("the welcome leaves when it is refused, also in the next visits", async ({ page }) => {
        await open(page);
        await accept_privacy_policy(page);
        await expect(page.getByTestId('Welcome')).toBeVisible();
        await open(page);
        await expect(page.getByTestId('Welcome')).toBeVisible();    // not answered yet
        await page.getByRole('button', { name: 'No, thanks' }).click();
        await expect(page.getByTestId('Welcome')).toBeHidden();
        await page.reload();
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('Welcome')).toBeHidden();
    });

    test("the welcome leaves when the user starts to work", async ({ page }) => {
        await open(page);
        await accept_privacy_policy(page);
        await expect(page.getByTestId('Welcome')).toBeVisible();
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Search Models', exact: true }).click();
        await expect(page.getByTestId('Operation')).toHaveCount(1);
        await expect(page.getByTestId('Welcome')).toBeHidden();
    });

    test("no welcome for who used the app before the tour existed", async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await open(page);
        await expect(page.getByTestId('Welcome')).toBeHidden();
    });

    test("a link to a recipe is never replaced by the tour", async ({ page }) => {
        const link = compress({ version: 1, input: ['a.'], recipe: [] }) + '%21';
        await open(page, `/?tour#${link}`);
        await accept_privacy_policy(page);
        await expect(page.getByTestId('InputPanel-textarea')).toContainText('a.');
        await expect(page.getByTestId('Welcome')).toBeHidden();
        await expect(page.getByTestId('Tour')).toBeHidden();
    });

    test("the tour starts again from the menu, in a new tab, and Escape closes it", async ({ page, context }) => {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await open(page);
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('menuitem', { name: 'Take the tour' }).click()]);
        await tab.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await expect(tab.getByTestId('Tour').getByRole('heading')).toHaveText('The input', { timeout: 15000 });
        // the facts are written while the editor starts
        await expect(tab.getByTestId('InputPanel').locator('.cm-content')).toContainText('border(calabria,basilicata).');
        expect(tab.url()).not.toContain('tour');    // not in the links to the recipe
        await tab.keyboard.press('Escape');
        await expect(tab.getByTestId('Tour')).toBeHidden();
        await expect(page.getByTestId('Tour')).toBeHidden();
    });

    test("who used the app before version 2 is told what is new, once", async ({ page }) => {
        await page.goto('/privacy-policy');
        await page.evaluate(() => { localStorage.clear(); localStorage.setItem('privacy-policy', 'accepted'); localStorage.setItem('tour', 'done'); });
        await open(page);
        await page.getByTestId('NewVersion').getByRole('button', { name: "See what's new" }).click();
        await expect(page.getByTestId('WhatsNew-moved')).toBeHidden();
        await page.getByText('Where did it go?').click();
        await expect(page.getByTestId('WhatsNew-moved')).toBeVisible();
        await page.getByRole('dialog').getByText('Close', { exact: true }).click();
        await expect(page.getByTestId('WhatsNew-moved')).toHaveCount(0);
        await expect(page.getByTestId('NewVersion')).toHaveCount(0);
        await page.reload();
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('NewVersion')).toHaveCount(0);
        await page.getByRole('button', { name: 'Recipe menu' }).click();      // it is still in the menu
        await page.getByRole('menuitem', { name: "What's new in version 2" }).click();
        await expect(page.getByText('Where did it go?')).toBeVisible();
    });

    test("the news are not for a first visit", async ({ page }) => {
        await open(page);
        await accept_privacy_policy(page);
        await page.getByRole('button', { name: 'No, thanks' }).click();
        await expect(page.getByTestId('NewVersion')).toHaveCount(0);
        await page.reload();
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('NewVersion')).toHaveCount(0);
    });

    test("an empty recipe tells how to start, after the first visit", async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('tour', 'done');
            localStorage.setItem('news', '2');
        });
        await page.goto('/');
        const empty = page.getByTestId('EmptyRecipe');
        await expect(empty).toBeVisible({ timeout: 15000 });
        await expect(empty.getByRole('link', { name: 'Tutorials and examples' })).toHaveAttribute('href', '/s');
        await expect(page.getByTestId('InputPanel')).toContainText('or a program to start with one of its models');

        await page.getByTestId('InputPanel').locator('.cm-content').fill('{a}. :- not a.');
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toHaveText(/^a\.\s*$/, { timeout: 15000 });
        await expect(empty.getByRole('link', { name: 'Take the tour' })).toHaveAttribute('href', /\?tour$/);     // not here: it changes the input

        const without = page.url();
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Search Models', exact: true }).click();
        await expect(empty).toHaveCount(0);
        await expect.poll(() => page.url()).not.toBe(without);      // the recipe is in the address
        await page.reload();
        await expect(page.getByTestId('Operation')).toHaveCount(1, { timeout: 15000 });
        await expect(empty).toHaveCount(0);
    });

    test("the tour starts from the empty recipe", async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('tour', 'done');
            localStorage.setItem('news', '2');
        });
        await page.goto('/');
        await page.getByTestId('EmptyRecipe').getByRole('button', { name: 'Take the tour' }).click();
        await expect(page.getByTestId('EmptyRecipe')).toHaveCount(0);
        await expect(page.getByTestId('Tour')).toBeVisible();
    });
});
