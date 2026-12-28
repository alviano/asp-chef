import {expect, test} from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

/*
 * The help of an operation, shown next to its button: the pointer can enter it, to follow a link or to copy the text.
 */

test.describe("Help of the operations", () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('operations-order', 'name');
        });
        await page.goto('/');
        await expect(page.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
    });

    // from the button to a link of the help, as a hand does
    async function enter(page) {
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Search Models', exact: true }).hover();
        const link = page.locator('.help-popover').getByRole('link').first();
        await expect(link).toBeVisible();
        await page.waitForTimeout(300);     // the text is loaded, and the box has its place
        const box = (await link.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 });
        await page.waitForTimeout(600);     // more than the time to close
        return link;
    }

    test("a link of the help can be clicked", async ({ page, context }) => {
        const link = await enter(page);
        const [example] = await Promise.all([context.waitForEvent('page'), link.click({ timeout: 5000 })]);
        await expect(example.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
    });

    test("the text of the help can be selected, also if the pointer goes out", async ({ page }) => {
        await enter(page);
        const help = page.locator('.help-popover');
        const box = (await help.locator('p').first().boundingBox())!;
        await page.mouse.move(box.x + 2, box.y + 8);
        await page.mouse.down();
        await page.mouse.move(box.x + 150, box.y + 8, { steps: 5 });
        expect((await page.evaluate(() => getSelection()!.toString())).length).toBeGreaterThan(5);
        const outside = (await help.boundingBox())!;
        await page.mouse.move(outside.x + outside.width + 60, box.y + 8, { steps: 5 });
        await page.waitForTimeout(600);
        await expect(help).toHaveCount(1);
        await page.mouse.up();
        await expect(help).toHaveCount(0);
    });

    test("the help closes with Escape, and when the pointer leaves it", async ({ page }) => {
        const help = page.locator('.help-popover');
        await enter(page);
        await page.keyboard.press('Escape');
        await expect(help).toHaveCount(0);
        await page.mouse.move(1200, 700);
        await enter(page);
        await page.mouse.move(1200, 700, { steps: 5 });
        await expect(help).toHaveCount(0);
    });

    test("the help closes when the operation is added", async ({ page }) => {
        const button = page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Search Models', exact: true });
        const help = page.locator('.help-popover');
        await button.hover();
        await expect(help).toHaveCount(1);
        await button.click();
        await expect(help).toHaveCount(0);
        await page.waitForTimeout(500);
        await expect(help).toHaveCount(0);
        await expect(page.getByTestId('Operation')).toHaveCount(1);
    });

    test("no popover is empty in the main menu", async ({ page }) => {
        const recipe = { version: 2, input: ['a.'], recipe: [{ id: '1', operation: 'Search Models', options: { rules: 'b.', height: 60, number: 1, apply: true, stop: false, show: true, readonly: false, hide_header: false } }] };
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.goto('about:blank');      // not only another hash in the same page
        await page.goto(`/#${compress(recipe)}%21`);
        await expect(page.getByTestId('Operation')).toHaveCount(1, { timeout: 15000 });
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        const menu = page.getByRole('menu'), popover = page.locator('.help-popover');
        const entries = menu.locator('[role^="menuitem"]');
        let described = 0;
        for (let i = 0; i < await entries.count(); i++) {
            await entries.nth(i).hover();
            await page.waitForTimeout(350);     // they are shown after a short pause
            if (await popover.count() > 0) {
                await expect(popover.locator('.help-popover-body')).toHaveText(/\w/);
                described++;
            }
        }
        expect(described).toBeGreaterThan(10);
        await menu.getByRole('menuitem', { name: 'Report or suggest' }).hover();     // its name is enough
        await page.waitForTimeout(400);
        await expect(popover).toHaveCount(0);
        await menu.getByRole('menuitem', { name: 'What is ASP Chef?' }).hover();
        await expect(popover).toContainText(/Version \d\S+, build \w+\./);

        await menu.getByRole('menuitem', { name: 'Remove all ingredients' }).hover();
        await expect(popover).toContainText('The input is not removed. You can undo it.');
        await menu.getByRole('menuitem', { name: 'Remove all ingredients' }).click();
        await expect(page.getByTestId('Operation')).toHaveCount(0);
        await expect(page.getByTestId('InputPanel').locator('.cm-content')).toContainText('a.');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.getByTestId('Operation')).toHaveCount(1);
    });
});
