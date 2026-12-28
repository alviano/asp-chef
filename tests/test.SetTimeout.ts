import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';
import {TestRecipe} from "./utils.js";

test("Set Timeout holds also for the ingredients added later", async ({ page }) => {
    const recipe = await TestRecipe.create(page);
    const options = { apply: true, show: true, stop: false, readonly: false, hide_header: false, seconds: 1 };
    await page.goto('about:blank');      // only another hash would not load the page
    await page.goto(`/#${compress({ version: 2, input: ['a.'], show_ingredient_details: true, show_ingredient_headers: true, recipe: [{ id: '1', operation: 'Set Timeout', options }] })}%21`);
    await expect(page.getByTestId('Operation')).toHaveCount(1, { timeout: 15000 });
    await recipe.complete_baking();
    // 12 pigeons in 11 holes: too hard for one second
    await recipe.search_models('{in(P,H) : H = 1..11} = 1 :- P = 1..12. :- in(P,H), in(Q,H), P < Q.');
    await expect(page.getByText('TIMEOUT 1 seconds').first()).toBeVisible({ timeout: 20000 });
});
