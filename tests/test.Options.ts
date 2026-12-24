import {expect, test} from '@playwright/test';
import {open_options, TestRecipe} from "./utils.js";

test.describe("Options of the ingredients", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("the list is closed, and names only the changed options", async () => {
        const ingredient = await recipe.ingredient('Search Models');
        const toggle = ingredient.getByTestId('Options-toggle');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(ingredient.getByTestId('SearchModels-models')).toHaveCount(0);
        await expect(ingredient.getByTestId('Options-changed')).toHaveCount(0);
        await toggle.click();
        await ingredient.getByTestId('SearchModels-models').fill('0');
        await ingredient.getByLabel('Error if the number differs').uncheck();
        await expect(ingredient.getByTestId('Options-changed')).toHaveCount(0);
        await toggle.click();
        await expect(ingredient.getByTestId('Options-changed')).toHaveText(['Models to find: 0', 'No error if the number differs']);
    });

    test("a changed option opens the list at it", async () => {
        const ingredient = await recipe.ingredient('Table');
        await open_options(ingredient);
        await expect(ingredient.getByLabel('Search bar')).toBeChecked();
        await ingredient.getByLabel('Search bar').uncheck();
        await expect(ingredient.getByTestId('Table-search')).toHaveCount(0);
        await ingredient.getByTestId('Options-toggle').click();
        await ingredient.getByText('No search bar').click();
        await expect(ingredient.getByLabel('Search bar')).toBeFocused();
        await ingredient.getByLabel('Search bar').check();
        await expect(ingredient.getByTestId('Table-search')).toBeVisible();
    });

    test("main options are always visible", async () => {
        const ingredient = await recipe.ingredient('Restore');
        await expect(ingredient.getByTestId('Restore-store')).toBeVisible();
        await expect(ingredient.getByLabel('Add to the input')).toBeVisible();
        await expect(ingredient.getByTestId('Options-toggle')).toHaveCount(0);
    });

    test("the height is changed by dragging, and saved", async ({ page }) => {
        const ingredient = await recipe.ingredient('Search Models');
        const rules = ingredient.getByTestId('SearchModels-rules');
        const box = await ingredient.getByTestId('HeightGrip').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + 5);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + 65, { steps: 4 });
        await expect(rules).toHaveCSS('height', '260px');
        await page.mouse.up();
        await page.waitForTimeout(300);     // the URL is updated after a short delay
        await page.reload();
        await expect(page.getByTestId('SearchModels-rules')).toHaveCSS('height', '260px', { timeout: 15000 });
        await page.getByTestId('HeightGrip').dblclick();
        await expect(page.getByTestId('SearchModels-rules')).toHaveCSS('height', '200px');
    });

    test("Escape while dragging takes the height back", async ({ page }) => {
        const ingredient = await recipe.ingredient('Search Models');
        const grip = ingredient.getByTestId('HeightGrip');
        const box = await grip.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + 5);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + 65, { steps: 4 });
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await expect(ingredient.getByTestId('SearchModels-rules')).toHaveCSS('height', '200px');
    });
});
