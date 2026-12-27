import {expect, test} from '@playwright/test';
import {open_options, TestRecipe} from "./utils.js";

/*
 * Behaviors at risk while operations are migrated from legacy Svelte syntax to runes:
 * - ingredient options are plain objects mutated in place (bindings in operations, Recipe.toggle_* methods),
 *   and the UI must still react to such mutations;
 * - Operation.svelte receives content as legacy slots (slot="output") or as snippets ({#snippet output()}).
 */

test.describe("Runes interop", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("editing an option bound in the ingredient updates the ingredient", async () => {
        const ingredient = await recipe.ingredient('Output');
        const container = ingredient.getByTestId('Output-textarea');
        await expect(container).toHaveCSS('height', '200px');
        for (let i = 0; i < 5; i++) {
            await ingredient.getByTestId('HeightGrip').press('ArrowDown');
        }
        await expect(container).toHaveCSS('height', '300px');
    });

    test("toggling the details from the header hides and shows the ingredient body", async () => {
        const ingredient = await recipe.ingredient('Output');
        await expect(ingredient.getByTestId('Output-textarea')).toBeVisible();
        await choose(ingredient, 'show');
        await expect(ingredient.getByTestId('Output-textarea')).toHaveCount(0);
        await choose(ingredient, 'show');
        await expect(ingredient.getByTestId('Output-textarea')).toBeVisible();
    });

    test("toggling the edit controls from the header hides the controls but not the output", async () => {
        const ingredient = await recipe.ingredient('Output');
        await expect(ingredient.getByTestId('HeightGrip')).toBeVisible();
        await choose(ingredient, 'readonly');
        await expect(ingredient.getByTestId('HeightGrip')).toHaveCount(0);
        await expect(ingredient.getByTestId('Output-textarea')).toBeVisible();
    });

    test("typing in an ingredient input re-bakes the recipe", async () => {
        await recipe.input('a. b. ab.');
        const ingredient = await recipe.ingredient('Filter');
        await ingredient.getByPlaceholder('Filter...').fill('a');
        await recipe.output('a.\nab.');
    });

    test("operation output passed to Operation is rendered (Output after a legacy ingredient)", async () => {
        await recipe.input('a. b.');
        await recipe.ingredient('Reverse Models');
        const ingredient = await recipe.ingredient('Output');
        await with_d_test(ingredient, async () => {
            await expect(ingredient.getByTestId('Output-textarea').locator('.d-test')).toHaveText('a.\nb.');
        });
    });

    test("popover content passed as a snippet is shown (ingredient header)", async ({ page }) => {
        const ingredient = await recipe.ingredient('Output');
        await ingredient.getByTestId('IngredientHeader-menu').click();
        await page.getByTestId('IngredientHeader-show').hover();
        await expect(page.locator('.popover').getByText('Options and results of the ingredient.')).toBeVisible();
    });

    test("popover content passed as a legacy slot is shown (operations panel)", async ({ page }) => {
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Filter', exact: true }).hover();
        await expect(page.locator('.popover').getByText('Add Filter Operation')).toBeVisible();
    });

    test("options edited in an operation drive its own UI and survive re-rendering (Set Optimization Strategy)", async ({ page }) => {
        const ingredient = await recipe.ingredient('Set Optimization Strategy');
        const algorithm = ingredient.getByRole('combobox').first();
        await open_options(ingredient);
        await expect(ingredient.getByText('Shrinking', { exact: true })).toBeVisible();
        await algorithm.selectOption('bb,lin');
        await expect(ingredient.getByText('Shrinking', { exact: true })).toHaveCount(0);
        await page.getByTestId('InputPanel-textarea').getByRole('textbox').fill('a.');   // re-bakes the recipe
        await recipe.complete_baking();
        await expect(algorithm).toHaveValue('bb,lin');
        await expect(ingredient.getByText('Shrinking', { exact: true })).toHaveCount(0);
        await algorithm.selectOption('usc,oll');
        await expect(ingredient.getByText('Shrinking', { exact: true })).toBeVisible();
        await ingredient.getByRole('checkbox').nth(1).check();
        await expect(ingredient.getByRole('checkbox').nth(1)).toBeChecked();
    });
});

async function with_d_test(location, callback) {
    await location.locator('.d-test').evaluateAll(elements => elements.forEach(element => element.style.display = 'block'));
    await callback();
}

/** An entry of the menu of an ingredient. */
async function choose(ingredient, entry: string) {
    await ingredient.getByTestId('IngredientHeader-menu').click();
    await ingredient.page().getByTestId(`IngredientHeader-${entry}`).click();
}
