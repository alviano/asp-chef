import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

// Every option edited in an ingredient must reach the recipe (Recipe.edit_operation): the recipe is then re-baked
// and saved in the URL, so the value survives a reload.
test.describe("Option edits", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    async function reload(page) {
        await page.waitForTimeout(300);     // the URL is updated after a short delay
        await page.reload();
        // generous timeout: after a reload, all operations are loaded again (slow when tests run in parallel)
        await expect(page.getByTestId('Operation').first()).toBeVisible({ timeout: 15000 });
        return page.getByTestId('Operation').first();
    }

    test("Set Optimization Strategy: k parameter and shrinking limit", async ({ page }) => {
        const ingredient = await recipe.ingredient('Set Optimization Strategy');
        await ingredient.getByRole('spinbutton').first().fill('3');
        await ingredient.locator('input[name="limit"]').fill('5');
        const reloaded = await reload(page);
        await expect(reloaded.getByRole('spinbutton').first()).toHaveValue('3');
        await expect(reloaded.locator('input[name="limit"]')).toHaveValue('5');
    });

    test("Keybinding: key", async ({ page }) => {
        const ingredient = await recipe.ingredient('Keybinding');
        await ingredient.getByRole('textbox').first().fill('Q');
        const reloaded = await reload(page);
        await expect(reloaded.getByRole('textbox').first()).toHaveValue('Q');
    });
});
