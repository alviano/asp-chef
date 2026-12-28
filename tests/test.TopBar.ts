import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';
import {choose_in_menu} from "./utils.js";

/*
 * The bar at the top: name and state of the recipe, and the menus.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const search = (id: string, rules: string) => ({ id, operation: 'Search Models', options: { ...common, rules, number: 1, raises: true,
    input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false } });

test.describe("Top bar", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, json = {}) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('operations-order', 'name');
        });
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe: [], ...json })}%21`);
        await expect(page.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
    }

    test("the logo opens a new recipe; on a phone its name leaves the room to the name of the recipe", async ({ page }) => {
        await open(page, { name: 'Graph coloring' });
        const logo = page.getByTestId('TopBar').getByRole('link', { name: 'ASP Chef' });
        await expect(logo).toHaveText('ASP Chef');
        await expect(logo.locator('img')).toHaveJSProperty('complete', true);
        expect(await logo.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
        await page.setViewportSize({ width: 360, height: 740 });
        await expect(logo.getByText('ASP Chef')).toBeHidden();
        const name = page.getByRole('textbox', { name: 'Name of the recipe' });
        await expect(name).toBeVisible();
        expect(await name.evaluate(field => field.scrollWidth <= field.clientWidth + 1)).toBe(true);     // not cut
        await logo.click();
        await expect(page.getByTestId('Operation')).toHaveCount(0);
        await expect(page).toHaveTitle('ASP Chef');
    });

    test("the name is in the title of the page and in the link; Escape restores it", async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('ASP Chef');
        const name = page.getByRole('textbox', { name: 'Name of the recipe' });
        await name.fill('Graph <b>coloring</b>');
        await name.press('Enter');
        await expect(page).toHaveTitle('Graph <b>coloring</b> - ASP Chef');
        await name.fill('Other');
        await name.press('Escape');
        await expect(name).toHaveValue('Graph <b>coloring</b>');
        await page.waitForTimeout(300);     // the URL is updated after a short delay
        await page.reload();
        await expect(name).toHaveValue('Graph <b>coloring</b>', { timeout: 15000 });
        await expect(page).toHaveTitle('Graph <b>coloring</b> - ASP Chef');
    });

    test("a recipe that cannot be edited shows its name only", async ({ page }) => {
        await open(page, { name: 'My page', readonly_ingredients: true });
        await expect(page.getByTestId('TopBar-name')).toHaveText('My page');
        await expect(page.getByRole('textbox', { name: 'Name of the recipe' })).toHaveCount(0);
    });

    test("a name that is not a text is ignored", async ({ page }) => {
        await open(page, { name: { x: 1 } });
        await expect(page).toHaveTitle('ASP Chef');
        await expect(page.getByTestId('TopBar-name')).toHaveValue('');
    });

    test("the state tells where the error is, and goes there", async ({ page }) => {
        const fillers = [1, 2, 3, 4, 5, 6].map(index => search(`f${index}`, `f(${index}).`));
        await open(page, { recipe: [...fillers, search('x', 'b(X).')] });
        const error = page.getByRole('button', { name: '1 error in #7. Search Models' });
        await expect(error).toBeVisible({ timeout: 15000 });
        const last = page.getByTestId('Operation').nth(6);
        await expect(last).not.toBeInViewport();
        await error.click();
        await expect(last).toBeInViewport();
    });

    test("pause and resume", async ({ page }) => {
        await open(page);
        const state = page.getByTestId('AspChef-baking-bar');
        await expect(state).toContainText('Ready');
        await page.getByRole('button', { name: 'Pause baking' }).click();
        await expect(state).toContainText('Paused');
        await page.getByRole('button', { name: 'Resume baking' }).click();
        await expect(state.getByText('Ready', { exact: true })).toBeVisible({ timeout: 10000 });
    });

    test("the version is in the menu, and the build in the window it opens", async ({ page }) => {
        const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
        await open(page);
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        const entry = page.getByRole('menuitem', { name: 'What is ASP Chef?' });
        await expect(entry).toContainText(version);
        await entry.click();
        await expect(page.getByTestId('About-version')).toHaveText(new RegExp(`^Version ${version}, build \\w+$`));
    });

    test("the menu shows and hides the panels", async ({ page }) => {
        await open(page);
        await choose_in_menu(page, 'Operations');
        await expect(page.getByTestId('OperationsPanel-list')).toBeHidden();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByTestId('InputPanel')).toBeHidden();
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        await expect(page.getByRole('menuitemcheckbox', { name: 'Operations' })).toHaveAttribute('aria-checked', 'false');
        await page.mouse.click(400, 600);
        await expect(page.getByRole('menu')).toHaveCount(0);
        await page.keyboard.press('ArrowLeft');     // nothing keeps the focus: the shortcuts of the page work
        await expect(page.getByTestId('OperationsPanel-list')).toBeVisible();
    });

    test("the shortcuts work after a click in the empty space of the recipe", async ({ page }) => {
        await open(page);
        await expect(page.getByTestId('EmptyRecipe')).toBeVisible();
        const space = await page.locator('#recipe_ingredients').boundingBox();
        await page.mouse.click(space.x + 20, space.y + 20);
        await page.keyboard.press('ArrowLeft');
        await expect(page.getByTestId('OperationsPanel-list')).toBeHidden();
    });

    test("? lists the keyboard shortcuts", async ({ page }) => {
        await open(page);
        const list = page.getByTestId('Shortcuts');
        await page.keyboard.press('?');
        await expect(list).toContainText('Preview as a page');
        await page.keyboard.press('Escape');
        await expect(list).toBeHidden();
        await choose_in_menu(page, 'Keyboard shortcuts');
        await expect(list).toBeVisible();
    });

    test("the settings of clingo are in the options, and in Ctrl K", async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        await expect(page.getByRole('menuitemcheckbox', { name: 'Remote clingo' })).toHaveCount(0);
        await page.keyboard.press('Escape');
        await page.keyboard.press('ControlOrMeta+k');
        await page.getByTestId('Palette-search').fill('remote clingo');
        await expect(page.getByRole('option', { name: /^Remote clingo/ })).toBeVisible();
    });

    test("the menu with the keyboard", async ({ page }) => {
        await open(page);
        const button = page.getByRole('button', { name: 'Recipe menu' });
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('menuitem', { name: 'Open a link safely' })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('menuitem', { name: 'Reload recipe' })).toBeFocused();
        await page.keyboard.press('End');
        await expect(page.getByRole('menuitem', { name: 'Remove all ingredients' })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('menuitem', { name: 'Open a link safely' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);
        await expect(button).toBeFocused();
        await page.keyboard.press('Enter');
        await page.keyboard.press('o');             // the shortcuts work in the menu, too
        await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible();
    });

    test("share copies the link", async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'reading the clipboard needs a permission that only Chromium can give');
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await open(page, { name: 'Shared' });
        await page.waitForTimeout(500);
        await page.getByRole('button', { name: 'Share the recipe' }).click();
        await page.getByRole('button', { name: 'Copy link' }).click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
        await expect(page.getByRole('heading', { name: 'Share' })).toHaveCount(0);
    });
});
