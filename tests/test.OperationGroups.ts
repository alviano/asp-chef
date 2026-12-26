import {expect, test} from '@playwright/test';

/*
 * The list of operations by group, and the same groups in Ctrl K.
 */

async function open(page, settings: Record<string, string> = {}) {
    await page.addInitScript((settings) => {
        for (const [key, value] of Object.entries({ 'privacy-policy': 'accepted', tour: 'done', news: '2', ...settings })) {
            if (localStorage.getItem(key) === null) {       // not when the page is loaded again
                localStorage.setItem(key, value as string);
            }
        }
    }, settings);
    await page.goto('/');
    await page.getByTestId('OperationsPanel-list').waitFor({ timeout: 30000 });
}

const panel = (page) => page.getByTestId('OperationsPanel-list');
const operation = (page, name: string) => panel(page).getByRole('button', { name, exact: true });
const group = (page, name: string) => panel(page).locator('.operations-group', { hasText: name });

test.describe("Groups of operations", () => {
    test.describe.configure({ mode: 'parallel' });

    test("only the operations that solve are in view at first, and the open groups are remembered", async ({ page }) => {
        await open(page);
        await expect(group(page, 'Solve').first()).toHaveAttribute('aria-expanded', 'true');
        await expect(operation(page, 'Search Models')).toBeVisible();
        await expect(operation(page, 'Filter')).toHaveCount(0);
        await group(page, 'Atoms').click();
        await operation(page, 'Filter').click();
        await expect(page.getByTestId('Operation')).toContainText('#1. Filter');
        await page.reload();
        await expect(operation(page, 'Filter')).toBeVisible({ timeout: 30000 });
        await group(page, 'Atoms').click();
        await expect(operation(page, 'Filter')).toHaveCount(0);
        await expect(panel(page).getByTestId('OperationsList-recent')).toContainText('Filter');
    });

    test("the title stays in view while its operations are scrolled", async ({ page }) => {
        await page.setViewportSize({ width: 1200, height: 500 });
        await open(page, { 'open-groups': '["models"]' });
        const list = panel(page).locator('.operations-list');
        await operation(page, 'Restore').scrollIntoViewIfNeeded();
        await expect(group(page, 'Models')).toBeInViewport({ ratio: 1 });
        await group(page, 'Models').click();
        await expect(operation(page, 'Restore')).toHaveCount(0);
        const top = (await group(page, 'Models').boundingBox()).y, box = await list.boundingBox();
        expect(top).toBeGreaterThanOrEqual(box.y - 1);
        expect(top).toBeLessThan(box.y + box.height);
    });

    test("operations are found also in closed groups, and by the name of the group", async ({ page }) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search'), buttons = panel(page).locator('.operation-button');
        await filter.fill('markd');
        await expect(buttons).toHaveText([/^Markdown/]);
        await filter.fill('charts');
        await expect(buttons.first()).toHaveText(/^Graph/);
        await expect(buttons.last()).toHaveText(/Apex Charts/);
        await expect(page.getByTestId('OperationsList-none')).toHaveCount(0);
        await filter.press('1');
        await expect(page.getByTestId('Operation')).toContainText('#1. Chart.js');
    });

    test("digits add what is in view", async ({ page }) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search');
        await filter.focus();
        await group(page, 'Models').click();
        await expect(filter).toBeFocused();
        await expect(operation(page, 'Select Model [7]')).toBeVisible();
        await filter.press('7');
        await expect(page.getByTestId('Operation')).toContainText('#1. Select Model');
    });

    test("they can be listed by name, also after a reload", async ({ page }) => {
        await open(page);
        await panel(page).getByRole('button', { name: 'A–Z' }).click();
        await expect(panel(page).locator('.operation-button').first()).toHaveText('Billboard.js');
        await expect(panel(page).locator('.operations-group')).toHaveCount(0);
        await page.reload();
        await expect(panel(page).locator('.operation-button').first()).toHaveText('Billboard.js', { timeout: 30000 });
        await page.keyboard.press('Control+k');
        await expect(page.getByRole('option').first()).toContainText('Billboard.js');
        await page.keyboard.press('Escape');
        await panel(page).getByRole('button', { name: 'Groups' }).click();
        await expect(group(page, 'Atoms')).toBeVisible();
    });

    test("Ctrl K has the same groups, and the keys go through the one just opened", async ({ page }) => {
        await open(page);
        await page.keyboard.press('Control+k');
        const dialog = page.getByRole('dialog'), search = page.getByTestId('Palette-search');
        await expect(search).toBeFocused();
        await dialog.locator('[data-group="atoms"]').click();
        await expect(search).toBeFocused();
        await expect(dialog.getByRole('option', { selected: true })).toContainText('Select Predicates');
        await search.press('ArrowDown');
        await search.press('Enter');
        await expect(page.getByTestId('Operation')).toContainText('#1. Filter');
        await expect(group(page, 'Atoms')).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Control+k');
        await search.fill('load from');
        await expect(dialog.getByRole('option').first()).toContainText('GitHub');
    });
});
