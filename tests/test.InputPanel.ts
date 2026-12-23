import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

async function check(recipe, input, trim, encode, expected_output) {
    await recipe.input(input, trim, encode);
    await recipe.output(expected_output);
}

test.describe("Input Panel", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("trim left", async () => {
        await check(recipe, ' input.', true, false, 'input.');
    });

    test("trim right", async () => {
        await check(recipe, 'input. ', true, false, 'input.');
    });

    test("encode", async () => {
        await check(recipe, 'input', false, true, '__base64__("aW5wdXQ=").');
    });

    test("encode also preserves spaces", async () => {
        await check(recipe, ' input ', false, true, '__base64__("IGlucHV0IA==").');
    });

    test("keybinding I focuses the input editor", async ({ page }) => {
        await page.locator('body').click({ position: { x: 1, y: 1 } });
        await page.keyboard.press('Escape');
        await page.keyboard.press('i');
        await expect(page.getByTestId("InputPanel-textarea").getByRole('textbox')).toBeFocused();
    });

    test("arrow keys hide and show the panels", async ({ page }) => {
        await page.locator('body').click({ position: { x: 1, y: 1 } });
        await page.keyboard.press('Escape');
        await page.keyboard.press('ArrowLeft');
        await expect(page.getByTestId('OperationsPanel-list')).toBeHidden();
        await page.keyboard.press('ArrowLeft');
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByTestId('InputPanel')).toBeHidden();
        await expect(page.getByTestId('OutputPanel')).toBeHidden();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByTestId('InputPanel')).toBeVisible();
    });

});
