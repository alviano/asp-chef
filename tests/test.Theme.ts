import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * The colors: the editor follows the system or the choice of the user, a page the choice of its author.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const PAGE = { show_operations: false, show_io_panel: false, show_ingredient_headers: false, readonly_ingredients: true };
const markdown = (id: string, text: string) => [
    { id: `${id}e`, operation: 'Encode', options: { ...common, predicate: `__${id}__`, content: text } },
    { id, operation: 'Markdown', options: { ...common, predicate: `__${id}__` } },
];

test.describe("Colors", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, json = {}) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('news', '2');
        });
        await page.goto('about:blank');
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe: [], ...json })}%21`);
        await expect(page.locator('#recipe_ingredients')).toBeVisible({ timeout: 15000 });
    }

    const theme = (page) => expect(page.locator('html'));

    test("the editor follows the system, until the user chooses", async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await open(page);
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
        await page.emulateMedia({ colorScheme: 'light' });
        await theme(page).toHaveAttribute('data-theme', 'chef');

        const toggle = async () => {
            await page.getByRole('button', { name: 'Recipe menu' }).click();
            await page.getByTestId('RecipePanel-dark').click();
        };
        await toggle();
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
        await page.reload();
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
        expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
        await toggle();     // as the system again
        await theme(page).toHaveAttribute('data-theme', 'chef');
        expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('');
        await page.emulateMedia({ colorScheme: 'dark' });
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
    });

    test("a page is light, unless its author chose; its editor is as the user wants", async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await open(page, PAGE);
        await expect(page.getByTestId('PageBar')).toBeVisible();
        await theme(page).toHaveAttribute('data-theme', 'chef');
        await page.getByRole('button', { name: 'Menu of the page' }).click();
        await page.getByTestId('Page-edit').click();
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');

        await open(page, { ...PAGE, page_colors: 'reader' });
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
        await page.emulateMedia({ colorScheme: 'light' });
        await theme(page).toHaveAttribute('data-theme', 'chef');
        await open(page, { ...PAGE, page_colors: 'dark' });
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
    });

    test("the author chooses the colors when sharing", async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'Share the recipe' }).click();
        await page.getByText('A page', { exact: true }).click();
        const colors = page.getByTestId('Share-colors');
        await expect(colors.getByRole('radio', { name: 'Light' })).toBeChecked();
        await colors.getByText('Dark', { exact: true }).click();
        const [preview] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('Share-preview').click()]);
        await expect(preview.getByTestId('PageBar')).toBeVisible({ timeout: 15000 });
        await theme(preview).toHaveAttribute('data-theme', 'chef-dark');
        await theme(page).toHaveAttribute('data-theme', 'chef');
    });

    test("what has its own colors is on a light sheet; the paper is light", async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await open(page, { recipe: [...markdown('plain', 'Plain text'), ...markdown('own', '<p style="background-color: #eeeeee">Own colors</p>')] });
        const color = (text: string) => page.locator('.output').getByText(text).evaluate(element => getComputedStyle(element).color);
        await expect(page.locator('.output').getByText('Own colors')).toBeVisible({ timeout: 15000 });
        expect(await color('Plain text')).toBe('rgb(230, 229, 223)');
        expect(await color('Own colors')).toBe('rgb(43, 44, 40)');
        await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
        await theme(page).toHaveAttribute('data-theme', 'chef');
        await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
        await theme(page).toHaveAttribute('data-theme', 'chef-dark');
    });
});
