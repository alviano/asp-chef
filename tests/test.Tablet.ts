import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * The editor on a tablet held upright, or in a narrow window: the list of operations is hidden, and Add is in the top bar.
 */

const UPRIGHT = { width: 820, height: 1180 }, SIDEWAYS = { width: 1180, height: 820 };
const nop = (id: string) => ({ id, operation: 'Nop', options: { stop: false, apply: true, show: true, readonly: false, hide_header: false } });

async function open(page, json = {}) {
    await page.addInitScript(() => {
        localStorage.setItem('privacy-policy', 'accepted');
        localStorage.setItem('news', '2');
    });
    await page.goto(`/#${compress({ version: 2, name: 'My recipe', input: ['a.'], recipe: [nop('1'), nop('2')], ...json })}%21`);
    await expect(page.getByTestId('Operation').first()).toBeVisible({ timeout: 15000 });
}

const list = (page) => page.getByTestId('OperationsPanel-list'), add = (page) => page.getByTestId('TopBar-add');
const width = async (page, column: string) => (await page.locator(`.${column}-column`).boundingBox()).width;
const link = (page) => page.evaluate(() => location.hash);

test.describe("On a tablet", () => {
    test.describe.configure({ mode: 'parallel' });
    test.use({ viewport: UPRIGHT, hasTouch: true });

    test("ingredients are added from the top bar, and the result stays in view", async ({ page }) => {
        await open(page);
        await expect(list(page)).toHaveCount(0);
        await expect(page.getByTestId('InputPanel')).toBeInViewport();
        await expect(page.getByTestId('OutputPanel')).toBeInViewport();
        expect(await width(page, 'io')).toBeCloseTo(820 * 0.4, 0);
        await add(page).tap();
        await expect(page.getByTestId('Palette-place')).toHaveText(/after #2. Nop/);
        await page.getByTestId('Palette-search').fill('clear');
        await page.getByRole('option', { name: /^Clear/ }).tap();
        await expect(page.getByTestId('Operation').nth(2)).toContainText('#3. Clear');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
        expect((await page.getByTestId('TopBar').boundingBox()).height).toBeLessThan(60);
    });

    test("the list is shown on request, and the link does not change", async ({ page }) => {
        await open(page);
        await expect.poll(() => link(page)).toContain('%21');
        const before = await link(page);
        const toggle = async (checked: boolean) => {
            await page.getByRole('button', { name: 'Recipe menu' }).tap();
            const entry = page.getByRole('menuitemcheckbox', { name: /Operations/ });
            await expect(entry).toBeChecked({ checked });
            await entry.tap();
        };
        await toggle(false);
        await expect(list(page)).toBeVisible();
        await page.waitForTimeout(500);     // the link is updated
        expect(await link(page)).toBe(before);
        await page.keyboard.press('Escape');
        await toggle(true);
        await expect(list(page)).toHaveCount(0);
    });

    test("turned sideways it has the usual columns, with their own widths", async ({ page }) => {
        await open(page);
        const grip = page.getByTestId('ColumnGrip-right');
        await grip.focus();
        await grip.press('ArrowLeft');
        await expect.poll(() => width(page, 'io')).toBeCloseTo(820 * 0.41, 0);
        await page.setViewportSize(SIDEWAYS);
        await expect(list(page)).toBeVisible();
        await expect(add(page)).toHaveCount(0);
        await expect.poll(() => width(page, 'io')).toBeCloseTo(1180 * 0.3, 0);
        await page.setViewportSize({ width: 1024, height: 1366 });      // the largest ones
        await expect(list(page)).toHaveCount(0);
        await expect.poll(() => width(page, 'io')).toBeCloseTo(1024 * 0.41, 0);
        await page.setViewportSize({ width: 1024, height: 768 });
        await expect(list(page)).toBeVisible();
    });

    test("a link that hides the list hides it also sideways, and one without editing has no Add", async ({ page }) => {
        await open(page, { show_operations: false, readonly_ingredients: true });
        await expect(add(page)).toHaveCount(0);
        await page.setViewportSize(SIDEWAYS);
        await expect(page.getByTestId('ColumnGrip-right')).toBeAttached();
        await expect(list(page)).toHaveCount(0);
    });

    test("the tour points to Add", async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.goto('/?tour');
        await expect(page.getByText('The input', { exact: true })).toBeVisible({ timeout: 15000 });
        await page.getByRole('button', { name: 'Next' }).tap();
        await expect(page.getByText('Add shows your ingredients')).toBeVisible();
        await expect(add(page)).toBeInViewport();
    });
});

test.describe("In a narrow window", () => {
    test.use({ viewport: { width: 900, height: 800 } });

    test("F finds an operation and the left arrow shows the list", async ({ page }) => {
        await open(page);
        await page.keyboard.press('f');
        await expect(page.getByTestId('Palette-search')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('Palette-search')).toHaveCount(0);
        await page.keyboard.press('ArrowLeft');
        await expect(list(page)).toBeVisible();
        await page.keyboard.press('f');
        await expect(page.getByTestId('OperationsDetail-search')).toBeFocused();
    });
});

test("the keys are shown only if there is a mouse or a trackpad", async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium emulates a device without mouse');
    for (const [isMobile, count] of [[true, 0], [false, 1]] as const) {
        const context = await browser.newContext({ viewport: SIDEWAYS, isMobile, hasTouch: isMobile });
        const page = await context.newPage();
        await open(page);
        await page.waitForTimeout(500);
        await expect(page.getByTestId('ShortcutHints')).toHaveCount(count);
        await context.close();
    }
});
