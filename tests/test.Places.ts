import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * Input and Output at the side, in the recipe or hidden, also after an ingredient.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const nop = (id: string) => ({ id, operation: 'Nop', options: common });
const recipe = [
    { id: '1', operation: 'Search Models', options: { ...common, rules: 'b :- a.', number: 1, raises: true,
        input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false } },
    nop('2'), nop('3'),
];
const PAGE = { show_operations: false, show_io_panel: false, show_ingredient_headers: false, readonly_ingredients: true };

test.describe("Places of Input and Output", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, json = {}) {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe, ...json })}%21`);
        await expect(page.locator('#recipe_ingredients')).toBeVisible({ timeout: 15000 });
    }

    async function choose(page, panel: 'Input' | 'Output', name: string) {
        await page.getByRole('button', { name: `${panel} menu` }).click();
        await page.getByRole('menu').getByText(name, { exact: true }).click();
    }

    const item = (page, index: number) => page.locator('#recipe_ingredients > *').nth(index);
    const text = (page, panel: 'Input' | 'Output') => page.getByTestId(`${panel}Panel`).locator(panel === 'Input' ? '.cm-content' : '.atoms');

    async function drag(page, grip, y: number) {
        const box = await grip.boundingBox();
        await page.mouse.move(box.x + 8, box.y + 8);
        await page.mouse.down();
        await page.mouse.move(box.x + 8, box.y + 20);
        await page.mouse.move(box.x + 8, y, { steps: 5 });
        await expect(page.locator('.drop-line')).toHaveCount(1);
        await page.mouse.up();
        await expect(page.locator('.drop-line')).toHaveCount(0);
    }

    const middle = async (locator) => {
        const box = await locator.boundingBox();
        return box.y + box.height / 2;
    };

    test("in the recipe, hidden and back, from the menus", async ({ page }) => {
        await open(page);
        await choose(page, 'Input', 'In the recipe');
        await expect(page.locator('.recipe-io').getByTestId('InputPanel')).toBeVisible();
        await expect(page.locator('.io-column').getByTestId('OutputPanel')).toBeVisible();
        await choose(page, 'Output', 'Hidden');
        await expect(page.locator('.io-column')).toHaveCount(0);
        await page.waitForTimeout(400);     // the URL is updated after a short delay
        await page.reload();
        await expect(page.locator('.recipe-io').getByTestId('InputPanel')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('OutputPanel')).toHaveCount(0);

        await page.getByRole('button', { name: 'Recipe menu' }).click();
        await expect(page.getByRole('menuitemcheckbox', { name: 'Output', exact: true })).toHaveAttribute('aria-checked', 'false');
        await page.getByRole('menuitemcheckbox', { name: 'Output', exact: true }).click();
        await expect(text(page, 'Output')).toHaveText('a. b.', { timeout: 15000 });
        await choose(page, 'Input', 'At the side');
        await expect(page.locator('.io-column').getByTestId('InputPanel')).toBeVisible();
    });

    test("at the side, a line tells the place on the page: it is dragged, moved with the arrows and removed", async ({ page }) => {
        await open(page);
        await choose(page, 'Input', 'After an ingredient');
        const line = page.getByTestId('PlaceLine-input');
        await expect(item(page, 0).getByTestId('PlaceLine-input')).toHaveText('On the page, Input is here');
        await expect(page.getByTestId('Place-inputWire')).toBeVisible();
        await expect(page.getByTestId('InputPanel')).toContainText('On the page: after #1. Search Models');
        await expect(page.locator('.io-column').getByTestId('InputPanel')).toBeVisible();

        await drag(page, page.getByRole('button', { name: 'Move Input' }), await middle(item(page, 1)) + 5);
        await expect(item(page, 1).getByTestId('PlaceLine-input')).toBeVisible();
        const grip = page.getByRole('button', { name: 'Move Input' });
        await grip.focus();
        await page.keyboard.press('ArrowDown');
        await expect(item(page, 2).getByTestId('PlaceLine-input')).toBeVisible();
        await expect(grip).toBeFocused();
        await page.keyboard.press('ArrowUp');
        await expect(item(page, 1).getByTestId('PlaceLine-input')).toBeVisible();
        await page.keyboard.press('Escape');

        // its ingredient is removed: after the previous one
        await item(page, 1).getByTestId('IngredientHeader-menu').click();
        await page.getByTestId('IngredientHeader-remove').click();
        await expect(item(page, 0).getByTestId('PlaceLine-input')).toBeVisible();

        await page.getByRole('button', { name: 'Remove the line of Input' }).click();
        await expect(line).toHaveCount(0);
        await expect(page.getByTestId('Place-inputWire')).toHaveCount(0);
    });

    test("the lines are joined to the panels between the columns, not over the ingredients", async ({ page }) => {
        await open(page, { input_after: 1, output_after: 2 });
        for (const panel of ['input', 'output']) {
            const path = page.getByTestId(`Place-${panel}Wire`).locator('path');
            const line = page.getByTestId(`PlaceLine-${panel}`);
            await expect.poll(async () => {
                const [x, y] = (await path.getAttribute('d')).match(/([\d.]+) H([\d.]+)$/).slice(1).map(Number).reverse();
                const box = await line.boundingBox();
                return Math.abs(x - box.x - box.width) + Math.abs(y - box.y - box.height / 2);
            }).toBeLessThan(3);
            const wire = await path.boundingBox(), ingredient = await page.locator('.ingredient-with-header').first().boundingBox();
            expect(wire.x).toBeGreaterThanOrEqual(ingredient.x + ingredient.width - 5);
        }
    });

    test("a line out of view has a button that goes there", async ({ page }) => {
        const nops = Array.from({ length: 30 }, (_, i) => nop(`${i + 1}`));
        await open(page, { recipe: nops, input_after: 29, output_after: 30 });
        const input = page.getByTestId('Place-input-go'), output = page.getByTestId('Place-output-go');
        await expect(input).toHaveText('Input is after #29');
        await expect(output).toHaveText('Output is after #30');
        const input_is_above = () => expect.poll(async () => (await output.boundingBox()).y - (await input.boundingBox()).y).toBeGreaterThan(30);
        await input_is_above();
        await input.click();
        await expect(page.getByTestId('PlaceLine-input')).toBeInViewport();
        await expect(input).toHaveCount(0);

        await page.goto('about:blank');     // not only another hash
        await open(page, { recipe: nops, input_after: 1, output_after: 2 });
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(30, { timeout: 15000 });
        await expect(page.getByTestId('PlaceLine-output')).toBeVisible();
        await page.locator('#recipe_panel_column').evaluate(column => { column.scrollTop = column.scrollHeight; });
        await expect(input).toHaveText('Input is after #1');
        await expect(output).toHaveText('Output is after #2');
        await input_is_above();
    });

    test("the pointer tells what can be dragged, and does not change while it is dragged", async ({ page }) => {
        await open(page, { input_after: 1 });
        await expect(text(page, 'Output')).toHaveText('a. b.', { timeout: 15000 });     // nothing moves any more
        const cursor = (x: number, y: number) => page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]);
        for (const grip of [page.getByRole('button', { name: 'Move Input' }), page.locator('.ingredient-header .drag').first()]) {
            await grip.hover();     // waits until it is still
            const box = await grip.boundingBox();
            const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
            expect(await cursor(x, y)).toBe('move');
            await page.mouse.down();
            await page.mouse.move(x, y + 15, { steps: 5 });
            await expect.poll(() => cursor(x, y + 15)).toBe('move');
            await page.mouse.up();
            await expect(page.locator('body')).not.toHaveClass(/dragging/);
        }
    });

    test("in the recipe, the panels are dragged; the data does not change", async ({ page }) => {
        await open(page, { input_place: 'recipe', output_place: 'recipe' });
        await expect(text(page, 'Output')).toHaveText('a. b.', { timeout: 15000 });
        await drag(page, page.getByRole('button', { name: 'Move Input' }), await middle(item(page, 1)) + 5);
        await expect(item(page, 1).getByTestId('InputPanel')).toBeVisible();
        await expect(text(page, 'Input')).toHaveText('a.');
        await choose(page, 'Output', 'After an ingredient');
        await expect(item(page, 2).getByTestId('OutputPanel')).toBeVisible();
        await text(page, 'Input').fill('c.');
        await expect(text(page, 'Output')).toHaveText('c.');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Move Output' }).focus();
        await page.keyboard.press('ArrowUp');
        await expect(item(page, 1).getByTestId('OutputPanel')).toBeVisible();
        await page.keyboard.press('ArrowDown');
        await expect(page.locator('.recipe-io-end').getByTestId('OutputPanel')).toBeVisible();
        await page.keyboard.press('Escape');
        await choose(page, 'Input', 'At the start');
        await expect(page.locator('#recipe_ingredients').getByTestId('InputPanel')).toHaveCount(0);
        await expect(text(page, 'Input')).toHaveText('c.');
    });

    test("on the page, Input is after its ingredient", async ({ page }) => {
        await open(page, { ...PAGE, input_place: 'recipe', input_after: 2 });
        await expect(item(page, 1).getByTestId('InputPanel')).toBeVisible();
        await expect(page.getByTestId('PlaceLine-input')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Move Input' })).toHaveCount(0);
        await expect(text(page, 'Input')).toHaveText('a.');
    });

    test("who shares a page finds the place already chosen", async ({ page }) => {
        await open(page, { input_after: 1 });
        await page.getByRole('button', { name: 'Share the recipe' }).click();
        await page.getByText('A page', { exact: true }).click();
        await expect(page.getByTestId('Share-input').getByRole('radio', { name: 'In the page' })).toBeChecked();
        await expect(page.getByTestId('Share-input')).toContainText('After #1. Search Models. Readers can change it');
        const [preview] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('Share-preview').click()]);
        await expect(item(preview, 0).getByTestId('InputPanel')).toBeVisible({ timeout: 15000 });
        await expect(preview.getByTestId('PageBar')).toBeVisible();
    });
});
