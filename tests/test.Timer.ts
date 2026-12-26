import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Timer", () => {
    test("the recipe runs again at each interval, until the timer is stopped", async ({ page }) => {
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        const times = async (ms: number) => {      // the different outputs seen in the next `ms`
            const seen = new Set<string>();
            for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) {
                const time = (await page.getByTestId('OutputPanel-textarea').innerText()).match(/__timer__\([^)]*\)/);
                if (time) seen.add(time[0]);
            }
            return seen.size;
        };
        await recipe.ingredient('Timer', async ingredient => {
            const seconds = ingredient.getByTitle('Seconds');
            await seconds.fill('2');
            await expect(ingredient.getByText('2 seconds', { exact: true })).toBeVisible();
            await page.waitForTimeout(1000);
            expect(await times(7000)).toBeGreaterThan(1);
            await ingredient.getByRole('button', { name: 'Active' }).click();
            await page.waitForTimeout(3000);     // the last run, after the click
            expect(await times(5000)).toBe(1);
        });
    });

    test("changes above a timer are run, also if the recipe waits longer than its interval", async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('baking-delay', '1500'));
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        // slow: the recipe waits the whole delay before running
        await recipe.ingredient('Javascript', async ingredient => {
            await ingredient.getByRole('textbox').fill('await new Promise(done => setTimeout(done, 400)); return input;');
        });
        await recipe.ingredient('Timer', async ingredient => {
            await ingredient.getByTitle('Seconds').fill('1');
        });
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText('__timer__', { timeout: 15_000 });
        await recipe.input('b.');
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText('b.', { timeout: 15_000 });
    });
});
