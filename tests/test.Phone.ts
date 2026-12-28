import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * The editor on a narrow screen: one part at a time, a bar at the bottom.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const search = (id: string, rules: string, options = {}) => ({ id, operation: 'Search Models', options: { ...common, rules, number: 1, raises: true,
    input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false, ...options } });
const chart = Buffer.from(JSON.stringify({ type: 'bar', data: { labels: ['a'], datasets: [{ data: [1] }] } })).toString('base64');

test.describe("On a phone", () => {
    test.describe.configure({ mode: 'parallel' });
    test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

    async function open(page, json = {}) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('news', '2');
        });
        await page.goto(`/#${compress({ version: 2, name: 'My recipe', input: ['a.'], recipe: [search('1', 'b.'), search('2', 'c.')], ...json })}%21`);
        await expect(page.getByTestId('PhoneBar')).toBeVisible({ timeout: 15000 });
    }

    const tab = (page, name: string) => page.getByTestId('PhoneBar').getByRole('button', { name, exact: true });
    const input = (page) => page.getByTestId('InputPanel'), output = (page) => page.getByTestId('OutputPanel').locator('.atoms');
    const ingredient = (page, index: number) => page.getByTestId('Operation').nth(index - 1);

    test("one part at a time, and nothing wider than the screen", async ({ page }) => {
        await open(page);
        await expect(page.getByTestId('OperationsPanel-list')).toHaveCount(0);
        await expect(ingredient(page, 1)).toBeVisible();
        await expect(input(page)).toBeHidden();
        await tab(page, 'Input').tap();
        await expect(input(page)).toBeVisible();
        await expect(ingredient(page, 1)).toBeHidden();
        await expect(output(page)).toBeHidden();
        await input(page).locator('.cm-content').fill('d.');
        await tab(page, 'Output').tap();
        await expect(output(page)).toHaveText('d. b. c.', { timeout: 15000 });
        await expect(input(page)).toBeHidden();
        for (const part of ['Input', 'Recipe', 'Output']) {
            await tab(page, part).tap();
            await expect(tab(page, part)).toHaveAttribute('aria-current', 'true');
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
            expect((await page.getByTestId('TopBar').boundingBox()).height).toBeLessThan(60);
            await expect(page.getByTestId('TopBar-menu').getByRole('button').or(page.getByRole('button', { name: 'Recipe menu' })).first()).toBeInViewport({ ratio: 1 });
        }
    });

    test("an ingredient is added from the list, where it says", async ({ page }) => {
        await open(page);
        await tab(page, 'Output').tap();
        await page.getByTestId('PhoneBar-add').tap();
        await expect(page.getByTestId('Palette-place')).toHaveText(/after #2. Search Models/);
        await page.getByTestId('Palette-search').fill('nop');
        await page.getByRole('option', { name: /^Nop/ }).tap();
        await expect(ingredient(page, 3).getByText('#3. Nop')).toBeInViewport();
        await expect(tab(page, 'Recipe')).toHaveAttribute('aria-current', 'true');

        await page.getByRole('button', { name: 'Add or change after #1' }).tap();
        await page.getByRole('menuitem', { name: 'Add an ingredient' }).tap();
        await page.getByTestId('Palette-search').fill('nop');
        await page.getByRole('option', { name: /^Nop/ }).tap();
        await expect(ingredient(page, 2).getByText('#2. Nop')).toBeVisible();
    });

    test("one button between two ingredients, with a menu that is all on the screen", async ({ page }) => {
        await open(page, { recipe: ['1', '2', '3', '4', '5', '6'].map(id => ({ id, operation: 'Nop', options: common })) });
        const gaps = page.getByTestId('IngredientGap');
        await expect(gaps.nth(0).getByTestId('IngredientGap-menu')).toHaveCount(1);
        await expect(gaps.nth(0).getByRole('button', { name: /Swap|Store|New ingredients/ })).toHaveCount(0);
        await page.getByRole('button', { name: 'Add or change after #1' }).tap();
        await page.getByRole('menuitem', { name: 'Store the models' }).tap();
        await expect(ingredient(page, 2).getByText('#2. Store')).toBeVisible();
        // near the bottom the menu opens above its button
        const last = page.getByRole('button', { name: 'Add or change after #6' });
        await last.evaluate(button => button.scrollIntoView({ block: 'end' }));
        await last.tap();
        for (const entry of await page.getByRole('menuitem').all()) {
            await expect(entry).toBeInViewport({ ratio: 1 });
        }
        await page.getByRole('menuitem', { name: 'Swap #6 and #7' }).tap();
        await expect(page.getByRole('menu')).toHaveCount(0);
    });

    test("skip and stop are in the menu of an ingredient", async ({ page }) => {
        await open(page);
        await expect(page.getByTestId('IngredientHeader-skip')).toHaveCount(0);
        await ingredient(page, 1).getByTestId('IngredientHeader-menu').tap();
        await page.getByRole('menuitemcheckbox', { name: 'Skip this ingredient' }).tap();
        await expect(ingredient(page, 1).getByText('Skipped')).toBeVisible();
        await tab(page, 'Output').tap();
        await expect(output(page)).toHaveText('a. c.', { timeout: 15000 });
    });

    test("the error is one tap away from every part", async ({ page }) => {
        await open(page, { recipe: [search('1', 'b.'), search('2', 'c c.')] });
        await tab(page, 'Input').tap();
        await expect(page.getByRole('button', { name: 'Recipe menu' })).toBeInViewport({ ratio: 1 });
        await page.getByTitle('Go to the error').tap();
        await expect(ingredient(page, 2)).toBeInViewport();
    });

    test("a chart is drawn also when the recipe is not in sight", async ({ page }) => {
        await open(page, { input: [''], recipe: [{ id: '1', operation: 'Chart.js', options: { ...common, predicate: '__chart__', multistage: false, echo: true } }] });
        await tab(page, 'Input').tap();
        await input(page).locator('.cm-content').fill(`__chart__("${chart}").`);
        await expect(page.locator('#recipe_panel_column canvas')).toHaveCount(1, { timeout: 15000 });
        await tab(page, 'Recipe').tap();
        await expect.poll(async () => (await page.locator('#recipe_panel_column canvas').boundingBox()).width).toBeGreaterThan(200);
    });

    test("the window to share fits the screen", async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'Share the recipe' }).tap();
        await page.getByText('A page', { exact: true }).tap();
        for (const button of ['Share-preview', 'Share-short', 'Share-copy']) {
            await page.getByTestId(button).scrollIntoViewIfNeeded();
            await expect(page.getByTestId(button)).toBeInViewport({ ratio: 1 });
        }
    });

    test("Input in the recipe has no part of its own; a recipe to read has no Add", async ({ page }) => {
        await open(page, { input_place: 'recipe', readonly_ingredients: true });
        await expect(tab(page, 'Input')).toHaveCount(0);
        await expect(input(page)).toBeVisible();
        await expect(page.getByTestId('PhoneBar-add')).toHaveCount(0);
    });

    test("an undo tells what it did, with buttons, and can be closed", async ({ page }) => {
        await open(page);
        await ingredient(page, 1).getByTestId('IngredientHeader-menu').tap();
        await page.getByTestId('IngredientHeader-remove').tap();
        const notice = page.getByTestId('UndoNotice');
        await expect(notice).toContainText('Removed #1. Search Models');
        await notice.getByRole('button', { name: 'Undo' }).tap();
        await expect(page.getByTestId('Operation')).toHaveCount(2);
        await notice.getByRole('button', { name: 'Close' }).tap();
        await expect(notice).toHaveCount(0);
    });

    test("the tour shows each part", async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.goto('/?tour');
        const tour = page.getByTestId('Tour');
        for (const [title, part] of [['The input', 'Input'], ['The operations', 'Recipe'], ['The recipe', 'Recipe'], ['The output', 'Output'], ['Between ingredients', 'Recipe'], ['More ingredients', 'Recipe']]) {
            await expect(tour).toContainText(title, { timeout: 15000 });
            await expect(tab(page, part)).toHaveAttribute('aria-current', 'true');
            await expect(tour).toBeInViewport({ ratio: 1 });
            if (title === 'The operations') {
                await expect.poll(async () => {
                    const [card, add] = [await tour.boundingBox(), await page.getByTestId('PhoneBar-add').boundingBox()];
                    return card.y + card.height <= add.y;
                }).toBe(true);
            }
            await tour.getByRole('button', { name: 'Next' }).click();
        }
        await expect(tour).toContainText('Bon appétit');
    });

    test("a notification does not cover the buttons of the tour", async ({ page }) => {
        const warnings: string[] = [];
        page.on('console', message => message.type() === 'warning' && warnings.push(message.text()));
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.goto('/?tour');
        const tour = page.getByTestId('Tour');
        await expect(tour).toContainText('The input', { timeout: 15000 });
        await expect(page).toHaveURL(url => !url.search.includes('tour'));
        expect(warnings.filter(text => text.includes('deprecated'))).toEqual([]);

        await tour.getByRole('button', { name: 'Next' }).click();
        await expect(tour).toContainText('The operations');
        await page.evaluate(() => console.warn('a long warning '.repeat(20)));
        const toast = page.locator('[data-sonner-toast]').filter({ hasText: 'a long warning' });
        await expect(toast).toBeVisible();
        await expect.poll(async () => {     // when it is in its place, it is where the card is
            const [card, box] = [await tour.boundingBox(), await toast.boundingBox()];
            return box.y < card.y + card.height && card.y < box.y + box.height;
        }).toBe(true);
        await tour.getByRole('button', { name: 'Next' }).click({ timeout: 3000 });
        await expect(tour).toContainText('The recipe');
    });
});
