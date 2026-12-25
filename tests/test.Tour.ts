import {expect, test} from '@playwright/test';
import {compress, uncompress} from 'dumbo-svelte/compress';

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
        await expect(page.getByTestId('Welcome')).toBeHidden();     // after the privacy policy
        await accept_privacy_policy(page);
        await page.getByRole('button', { name: 'Take the tour' }).click();
        await expect(page.getByTestId('Welcome')).toBeHidden();

        const tour = page.getByTestId('Tour');
        for (const title of ['The input', 'The operations', 'The recipe', 'The output', 'More ingredients']) {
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
        await expect(tour.getByRole('heading')).toHaveText('More ingredients');
        await tour.getByRole('button', { name: 'Next' }).click();
        await tour.getByRole('button', { name: 'Start cooking' }).click();
        await expect(tour).toBeHidden();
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
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Clear', exact: true }).click();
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

    test("the tour starts again from the navigation bar, in a new tab, and Escape closes it", async ({ page, context }) => {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await open(page);
        const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Tour' }).click()]);
        await tab.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await expect(tab.getByTestId('Tour').getByRole('heading')).toHaveText('The input', { timeout: 15000 });
        // the facts are written while the editor starts
        await expect(tab.getByTestId('InputPanel').locator('.cm-content')).toContainText('border(calabria,basilicata).');
        expect(tab.url()).not.toContain('tour');    // not in the links to the recipe
        await tab.keyboard.press('Escape');
        await expect(tab.getByTestId('Tour')).toBeHidden();
        await expect(page.getByTestId('Tour')).toBeHidden();
    });

    test("version 2 is offered while the recipe is empty", async ({ page, context }) => {
        await context.route('**/v2/**', route => route.fulfill({ contentType: 'text/html', body: 'version 2' }));
        await open(page);
        const offer = page.getByTestId('TryNewVersion');
        await expect(offer).toHaveCount(0);     // after the privacy policy
        await accept_privacy_policy(page);
        await expect(page.getByTestId('Welcome')).toBeVisible();
        await expect(offer).toBeVisible();
        await page.getByRole('button', { name: 'No, thanks' }).click();
        await page.reload();
        await expect(offer).toBeVisible({ timeout: 15000 });

        const opened = context.waitForEvent('page');
        await offer.getByRole('button', { name: 'Try version 2' }).click();
        expect(new URL((await opened).url()).pathname).toBe('/v2/');

        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Nop', exact: true }).click();
        await expect(offer).toHaveCount(0);
        await expect(page.getByTestId('RecipePanel-new-version')).toBeVisible();
    });

    test("a copy of the recipe opens in version 2", async ({ page, context }) => {
        await context.route('**/v2/**', route => route.fulfill({ contentType: 'text/html', body: 'version 2' }));
        await open(page, `/#${compress({version: 1, input: ['a.'], recipe: [{id: '1', operation: 'Nop', options: {apply: true, show: true}}]})}%21`);
        await accept_privacy_policy(page);
        const opened = context.waitForEvent('page');
        await page.getByTestId('RecipePanel-new-version').click();
        const url = new URL((await opened).url());
        expect(url.pathname).toBe('/v2/');
        const recipe = uncompress(url.hash.slice(1).replace(/%21$/, '')) as {version: number, input: unknown, recipe: {operation: string}[]};
        expect(recipe.version).toBe(2);
        expect(recipe.recipe.map(({ operation }) => operation)).toEqual(['Nop']);
    });
});
