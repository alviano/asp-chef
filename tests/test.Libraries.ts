import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

/* Operations showing the output with a library: its stylesheet is served with the app, not by another site. */
test.describe("Libraries", () => {
    let recipe;
    let external: string[];

    test.beforeEach(async ({ page }) => {
        external = [];
        await page.route(url => url.hostname !== 'localhost', route => {
            external.push(route.request().url());
            return route.abort();
        });
        recipe = await TestRecipe.create(page);
    });

    async function show(operation: string, predicate: string, configuration: string) {
        await recipe.input(`${predicate}("${btoa(configuration)}").`);
        await recipe.ingredient(operation);
    }

    test("TreeSpider", async ({ page }) => {
        await show('TreeSpider', '__tree__', `{tree_data: [{id: "1", name: "Root", role: "R", location: "X"},
            {id: "2", parentId: "1", name: "Child", role: "C", location: "Y"}], tree_type: "cellar", width: "100%"}`);
        await expect(page.getByText('Child').first()).toBeVisible({ timeout: 15000 });
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ts-root-el-bg-image'))).not.toBe('');
        // its font is served by the app: no connection to Google (<link rel="preconnect"> is not a request)
        await expect(page.locator('link[href*="fonts.g"]')).toHaveCount(0);
        expect(await page.evaluate(async () => (await document.fonts.load('16px Lato')).length)).toBeGreaterThan(0);
        expect(external).toEqual([]);
    });

    test("Tabulator", async ({ page }) => {
        await show('Tabulator', '__tab__', '{data: [{id: 1, name: "Bob"}], columns: [{title: "Name", field: "name"}]}');
        await expect(page.locator('.tabulator-cell', { hasText: 'Bob' })).toBeVisible({ timeout: 15000 });
        await expect(page.locator('.tabulator')).toHaveCSS('position', 'relative');
        await expect(page.locator('.tabulator')).toHaveCSS('background-color', 'rgb(136, 136, 136)');
        expect(external).toEqual([]);
    });
});
