import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * Recipes shared as a page (no title bars, no editing), and the window to share them.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const recipe = [
    { id: '1', operation: 'Search Models', options: { ...common, rules: 'b :- a.', number: 1, raises: true,
        input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false } },
    { id: '2', operation: 'Table', options: { ...common } },
];
const PAGE = { show_operations: false, show_io_panel: false, show_ingredient_headers: false, readonly_ingredients: true };

test.describe("Pages", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, json = {}) {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe, ...json })}%21`);
        await expect(page.locator('#recipe_ingredients')).toBeVisible({ timeout: 15000 });
    }

    const input = (page) => page.getByTestId('InputPanel').locator('.cm-content');
    const output = (page) => page.getByTestId('OutputPanel').locator('.atoms');

    test("a link of before 2.0 is a page, with a menu to edit it", async ({ page }) => {
        await open(page, { ...PAGE, show_operations: true });
        await expect(page.getByTestId('PageBar')).toBeVisible();
        await expect(page.getByTestId('TopBar')).toHaveCount(0);
        await expect(page.getByTestId('OperationsPanel-list')).toHaveCount(0);
        await expect(page.getByTestId('InputPanel')).toHaveCount(0);

        await page.getByRole('button', { name: 'Menu of the page' }).click();
        await expect(page.getByRole('menuitem')).toHaveText([/Edit this recipe/, /Copy link/, /Reload recipe/, /Report or suggest/, /What is ASP Chef/]);
        await page.getByRole('menuitem', { name: 'Edit this recipe' }).click();
        await expect(page.getByTestId('TopBar')).toBeVisible();
        await expect(page.getByTestId('PageBar')).toHaveCount(0);
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible();
        await expect(page.getByTestId('IngredientHeader-menu')).toHaveCount(2);
        await expect(output(page)).toContainText('b.');
    });

    test("E opens the editor of a page; it does not come back alone", async ({ page }) => {
        await open(page, PAGE);
        await page.keyboard.press('e');
        await expect(page.getByTestId('TopBar-name')).toBeVisible();
        await page.waitForTimeout(400);     // the URL is updated after a short delay
        await page.reload();
        await expect(page.getByTestId('TopBar-name')).toBeVisible({ timeout: 15000 });
    });

    test("a paused page can be run", async ({ page }) => {
        await open(page, { ...PAGE, pause_baking: true });
        await expect(page.getByTestId('PageBar')).toContainText('Paused');
        await expect(page.getByTestId('PausedNotice')).toContainText('The recipe is paused');
        await page.getByRole('button', { name: 'Resume baking' }).click();
        await expect(page.getByTestId('Operation').last()).toContainText('b', { timeout: 15000 });
        await expect(page.getByTestId('PageBar')).not.toContainText('Paused');
    });

    test("Input and Output in the recipe: readers change the input", async ({ page }) => {
        await open(page, { ...PAGE, input_place: 'recipe', output_place: 'recipe' });
        await expect(page.locator('.io-column')).toHaveCount(0);
        await expect(output(page)).toHaveText('a. b.', { timeout: 15000 });
        await input(page).fill('c.');
        await expect(output(page)).toHaveText('c.');
        const [top, middle, bottom] = await Promise.all([input(page), page.getByTestId('Operation').first(), output(page)]
            .map(async locator => (await locator.boundingBox()).y));
        expect(top).toBeLessThan(middle);
        expect(middle).toBeLessThan(bottom);
        await expect(page.getByTestId('InputPanel').getByRole('button', { name: 'Encode' })).toHaveCount(0);

        // they stay there in the editor, and in its link
        await page.keyboard.press('Escape');
        await page.keyboard.press('e');
        await expect(page.locator('.recipe-io').getByTestId('InputPanel')).toBeVisible();
        await expect(page.getByTestId('InputPanel').getByRole('button', { name: 'Encode' })).toBeVisible();
    });

    test("the menu does not cover the controls of the recipe", async ({ page }) => {
        const slider = { id: '3', operation: 'Slider', options: { ...common, label: 'Slide', predicate: '__range__', output_predicate: '__value__',
            show_index: true, show_slider: true, min: 1, max: 5, value: 1 } };
        await open(page, { ...PAGE, input: ['__range__(1,1,5).'], recipe: [slider] });
        const menu = page.getByRole('button', { name: 'Menu of the page' });
        const controls = page.locator('#recipe_ingredients').getByRole('button');
        await expect(controls.last()).toBeVisible({ timeout: 15000 });
        await expect.poll(async () => {
            const box = await menu.boundingBox(), other = await controls.last().boundingBox();
            return box.y + box.height <= other.y;
        }).toBe(true);
        await controls.last().click();
    });

    test("on a phone, a page is one column", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 700 });
        await open(page, { ...PAGE, input_place: 'side', output_place: 'recipe' });
        await expect(page.getByTestId('OutputPanel')).toBeVisible();
        const recipe_box = await page.locator('#recipe_panel_column').boundingBox();
        const input_box = await page.getByTestId('InputPanel').boundingBox();
        expect(recipe_box.width).toBe(390);
        expect(input_box.width).toBeGreaterThan(380);
        expect(input_box.y).toBeGreaterThanOrEqual(recipe_box.y + recipe_box.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
        await input(page).scrollIntoViewIfNeeded();
        await expect(input(page)).toBeInViewport();
    });

    test("preview as a page, from the menu, Ctrl K and V: the same of the window to share", async ({ page, context }) => {
        await open(page, { output_place: 'recipe' });
        await expect(output(page)).toHaveText('a. b.', { timeout: 15000 });
        await page.getByRole('button', { name: 'Share the recipe' }).click();
        await page.getByTestId('Share-view').getByText('A page').click();
        const expected = await page.getByTestId('Share-preview').getAttribute('href');
        await page.keyboard.press('Escape');

        const from_menu = async () => {
            await page.getByRole('button', { name: 'Recipe menu' }).click();
            await page.getByTestId('TopBar-preview').click();
        };
        const from_palette = async () => {
            await page.keyboard.press('Control+k');
            await page.getByTestId('Palette-search').fill('as a page');
            await page.getByTestId('Palette-search').press('Enter');
        };
        const from_key = async () => {
            await page.keyboard.press('Escape');    // no field in use
            await page.keyboard.press('v');
        };
        for (const choose of [from_menu, from_palette, from_key]) {
            const [preview] = await Promise.all([context.waitForEvent('page'), choose()]);
            await expect(preview.getByTestId('PageBar')).toBeVisible({ timeout: 15000 });
            await expect(output(preview)).toHaveText('a. b.', { timeout: 15000 });
            await expect(preview.getByTestId('InputPanel')).toHaveCount(0);
            await preview.keyboard.press('v');      // nothing: it is already a page
            expect(new URL(preview.url()).hash).toBe(new URL(expected, page.url()).hash);
            await preview.close();
            await expect(page.getByTestId('TopBar')).toBeVisible();     // the view of the author does not change
        }
        expect(context.pages()).toHaveLength(1);
    });

    test("the window to share: preview of a page, the view of the author does not change", async ({ page }) => {
        await open(page, { name: 'My page' });
        await page.waitForTimeout(400);
        const url = page.url();
        await page.getByRole('button', { name: 'Share the recipe' }).click();
        await expect(page.getByTestId('Share-input')).toHaveCount(0);
        await page.getByText('A page', { exact: true }).click();
        await expect(page.getByTestId('Share-input').getByRole('radio', { name: 'Hidden' })).toBeChecked();
        await page.getByTestId('Share-input').getByText('In the page').click();
        await page.getByTestId('Share-output').getByRole('radio', { name: 'Hidden' }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByTestId('Share-output').getByRole('radio', { name: 'At the end' })).toBeChecked();

        const [preview] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('Share-preview').click()]);
        await expect(preview.getByTestId('PageBar')).toBeVisible({ timeout: 15000 });
        await expect(preview).toHaveTitle('My page - ASP Chef');
        await expect(preview.locator('.recipe-io').getByTestId('InputPanel')).toBeVisible();
        await expect(output(preview)).toHaveText('a. b.', { timeout: 15000 });

        expect(page.url()).toBe(url);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('heading', { name: 'Share' })).toHaveCount(0);
        await expect(page.locator('.io-column').getByTestId('InputPanel')).toBeVisible();
    });

    test("the menu does not cover a long title", async ({ page }) => {
        const content = Buffer.from(`# ${'A long title '.repeat(20)}`).toString('base64');
        const options = { apply: true, show: true, predicate: '__base64__' };
        await page.goto(`/#${compress({
            version: 2, input: [`__base64__("${content}").`], show_ingredient_headers: false, readonly_ingredients: true,
            show_io_panel: false, recipe: [{ id: '1', operation: 'Markdown', options }],
        })}%21`);
        const title = page.getByRole('heading', { name: /A long title/ });
        await expect(title).toBeVisible({ timeout: 15000 });
        await expect(async () => {
            const [menu, text] = [await page.getByTestId('PageBar').boundingBox(), await title.boundingBox()];
            expect(menu.y + menu.height).toBeLessThanOrEqual(text.y + 1);
        }).toPass({ timeout: 10000 });
    });
});

// it says something on the production build (npm run test:browsers), whose HTML asks at once for the files of the main page
test("no file of the app is downloaded twice", async ({ page }) => {
    const requests: string[] = [];
    page.on('request', request => requests.push(request.url()));
    await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
    await page.goto('/');
    await expect(page.getByTestId('TopBar')).toContainText('Ready', { timeout: 30000 });
    const files = requests.filter(url => url.includes('/_app/immutable/'));
    expect(files.filter((url, i) => files.indexOf(url) !== i)).toEqual([]);
});
