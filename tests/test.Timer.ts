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
});
