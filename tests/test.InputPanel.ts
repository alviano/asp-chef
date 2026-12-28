import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

async function check(recipe, input, trim, encode, expected_output) {
    await recipe.input(input, trim, encode);
    await recipe.output(expected_output);
}

// not recipe.output: it leaves the page for /headless
const output = page => page.getByTestId('OutputPanel-textarea').locator('.d-test');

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

    test("a button adds a model, at the cursor or at the end", async ({ page }) => {
        const editor = page.getByTestId("InputPanel-textarea").getByRole('textbox');
        const lines = page.getByTestId("InputPanel-textarea").locator('.cm-line');
        const button = page.getByTestId("InputPanel").getByRole('button', { name: 'Add a model' });
        await recipe.input('a.\nb.');
        await editor.press('Control+End');
        await button.click();
        await expect(lines).toHaveText(['a.', 'b.', '§', '']);
        await expect(editor).toBeFocused();
        await page.keyboard.type('c.');
        await editor.press('Control+Home');
        await editor.press('End');
        await button.click();
        await expect(lines).toHaveText(['a.', '§', 'b.', '§', 'c.']);
        await page.keyboard.type('d. ');
        await expect(page.getByTestId("InputPanel")).toContainText('3 models');
        await recipe.output('a.\n§\nd.\nb.\n§\nc.');
    });

    test("a click in the panel does not take the focus from the editor", async ({ page }) => {
        const panel = page.getByTestId("InputPanel");
        const editor = panel.getByRole('textbox');
        await editor.click();
        await page.keyboard.type('a.\nb.');
        const box = (await panel.boundingBox())!;
        // the title, the number of models, the numbers of the lines, and below the text
        await panel.locator('.card-header').click({ position: { x: 25, y: 20 } });
        await expect(editor).toBeFocused();
        await panel.getByText('1 model').click();
        await expect(editor).toBeFocused();
        await panel.locator('.cm-gutters').click();
        await expect(editor).toBeFocused();
        await editor.press('Control+Home');
        await page.mouse.click(box.x + box.width / 2, box.y + box.height - 40);
        await expect(editor).toBeFocused();
        await page.keyboard.type(' c.');
        await expect(panel.locator('.cm-line')).toHaveText(['a.', 'b. c.']);
    });

    test("keybinding I focuses the input editor", async ({ page }) => {
        await page.locator('body').click({ position: { x: 1, y: 1 } });
        await page.keyboard.press('Escape');
        await page.keyboard.press('i');
        await expect(page.getByTestId("InputPanel-textarea").getByRole('textbox')).toBeFocused();
    });

    test("clear with Shift, and undo", async ({ page }) => {
        const menu = page.getByTestId('PlaceMenu-input'), bin = page.getByTestId('PlaceMenu-input-shift-clear');
        const notice = page.getByTestId('UndoNotice');
        await recipe.input('a. b.');
        await expect(output(page)).toHaveText('a. b.', { timeout: 15000 });
        await page.locator('body').click({ position: { x: 1, y: 1 } });
        await menu.hover();
        await expect(bin).toBeHidden();
        const place = await menu.boundingBox();
        await page.keyboard.down('Shift');
        await expect(bin).toBeVisible();
        expect(await bin.boundingBox()).toEqual(place);     // nothing moves under the pointer
        await page.mouse.down();
        await page.mouse.up();
        await page.keyboard.up('Shift');
        await expect(bin).toBeHidden();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByTestId('InputPanel-textarea').locator('.d-test')).toHaveText('');
        await expect(notice).toContainText('Cleared Input');

        await page.getByTestId('TopBar-undo').click();
        await expect(notice).toContainText('Undone: cleared Input');
        await expect(page.getByTestId('InputPanel-textarea').locator('.d-test')).toHaveText('a. b.');
        await expect(output(page)).toHaveText('a. b.');
        await page.getByTestId('TopBar-redo').click();
        await expect(page.getByTestId('InputPanel-textarea').locator('.d-test')).toHaveText('');
    });

    test("the menu asks before it clears, and that can be undone, too", async ({ page }) => {
        await recipe.input('a. b.');
        await expect(output(page)).toHaveText('a. b.', { timeout: 15000 });
        await page.getByTestId('PlaceMenu-input').click();
        await page.getByText('Clear input').click();
        await page.getByRole('dialog').getByRole('button', { name: /^(yes|ok|confirm)/i }).click();
        await expect(page.getByTestId('InputPanel-textarea').locator('.d-test')).toHaveText('');
        await page.getByTestId('TopBar-undo').click();
        await expect(output(page)).toHaveText('a. b.');
    });

    test("capital letters typed in the input do not show the button to clear it", async ({ page }) => {
        await page.getByTestId('InputPanel-textarea').getByRole('textbox').click();
        await page.keyboard.down('Shift');
        await page.keyboard.press('A');
        await page.waitForTimeout(600);
        await expect(page.getByTestId('PlaceMenu-input-shift-clear')).toBeHidden();
        await page.keyboard.up('Shift');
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
