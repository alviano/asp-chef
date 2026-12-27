import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

/*
 * Store and Restore in the browser: how they are added, and what cannot be restored.
 */
test.describe("Buttons of Store and Restore", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("Store and Restore are added between two ingredients", async ({ page }) => {
        await recipe.input('a.');
        await recipe.search_models('b.');
        await recipe.select_predicates('b');
        const gap = page.getByTestId('IngredientGap');
        await expect(page.getByTestId('IngredientGap-restore')).toHaveCount(0);     // nothing is stored
        await gap.first().getByTestId('IngredientGap-store').click();
        await expect(page.getByTestId('Operation').nth(1)).toContainText('Store');
        await gap.nth(2).getByTestId('IngredientGap-restore').click();
        await expect(page.getByTestId('Restore-store').locator('option:checked')).toHaveText('#2. Store (1 model)');
        await expect(page.getByTestId('Store-restores')).toContainText('#4');
        await recipe.output('b.\na.\nb.');
    });

    test("a Store adds its Restore; the panel chooses the last Store", async ({ page }) => {
        await recipe.input('a.');
        const store = await recipe.store();
        await store.getByTestId('Store-add').click();
        await expect(page.getByTestId('Restore-store').locator('option:checked')).toContainText('#1. Store');
        await store.getByTestId('Store-name').fill('initial facts');
        await expect(page.getByTestId('Restore-store').locator('option:checked')).toHaveText('#1. initial facts (1 model)');
        await recipe.store();
        await recipe.ingredient('Restore');
        await expect(page.getByTestId('Restore-store').last().locator('option:checked')).toContainText('#3. Store');
    });

    test("a Restore above its Store is an error, also if the models were stored before", async ({ page }) => {
        await recipe.input('a.');
        const store = await recipe.store();
        await store.getByTestId('Store-add').click();
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toHaveText('a. a.', { timeout: 15000 });
        await page.getByRole('button', { name: 'Swap #1 and #2' }).click();
        const restore = page.getByTestId('Operation').first();
        await expect(restore).toContainText('#2. Store must be above this ingredient');
        await expect(page.getByTestId('TopBar')).toContainText('1 error in #1. Restore');
        await restore.getByTestId('Restore-move').click();
        await expect(page.getByTestId('Operation').first()).toContainText('Store');
        await expect(page.getByTestId('TopBar')).toContainText('Ready');
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toHaveText('a. a.', { timeout: 15000 });
    });

    test("the models of a skipped Store are not restored", async ({ page }) => {
        await recipe.input('a.');
        const store = await recipe.store();
        await store.getByTestId('Store-add').click();
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toHaveText('a. a.', { timeout: 15000 });
        await page.getByTestId('IngredientHeader-skip').first().click();
        await expect(page.getByTestId('Operation').last()).toContainText('#1. Store is skipped');
        await page.getByTestId('IngredientHeader-skip').first().click();
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toHaveText('a. a.', { timeout: 15000 });
    });
});
