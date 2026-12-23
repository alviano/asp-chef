import {expect, test} from '@playwright/test';
import {compress, uncompress} from 'dumbo-svelte/compress';
import {TestRecipe, with_d_test_elements} from "./utils.js";

// the recipe in the URL of the page, as JSON
function recipe_of(url: string) {
    return uncompress(decodeURIComponent(url.split('#')[1]).replace(/!$/, ''));
}

function link_of(json: unknown) {
    return compress(json) + '%21';
}

async function expect_output(page, output: string) {
    await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async location => {
        await expect(location.locator('.d-test')).toHaveText(output, { timeout: 10000 });
    });
}

test.describe("Routes and loading of recipes", () => {
    let recipe;
    let page;

    // input a., rules c.: the output is a. c.
    test.beforeEach(async ({ page: the_page }) => {
        page = the_page;
        recipe = await TestRecipe.create(page);
        await recipe.input(`a.`);
        await recipe.search_models(`c.`);
        await recipe.complete_baking();
        await expect_output(page, `a. c.`);
        await recipe.delay(150);    // wait for the URL to update
    });

    test("/open replaces the input of the recipe", async () => {
        const json = recipe_of(page.url());
        await page.goto(`/open#${compress({ input: 'b.' })};${link_of(json)}`);
        await expect(page).toHaveURL(/\/#/);
        await expect_output(page, `b. c.`);
    });

    test("/open with no input", async () => {
        const json = recipe_of(page.url());
        await page.goto(`/open#;${link_of(json)}`);
        await expect(page).toHaveURL(/\/#/);
        await expect_output(page, `c.`);
    });

    test("/safe-open loads the recipe with baking paused", async () => {
        const json = recipe_of(page.url());
        json.input = ['b.'];
        await page.goto(`/safe-open#${link_of(json)}`);
        await expect(page).toHaveURL(/\/#/);
        expect(recipe_of(page.url()).pause_baking).toBe(true);
        await expect(page.getByTestId('Operation')).toHaveCount(1);
        await page.waitForTimeout(1000);
        await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async location => {
            await expect(location.locator('.d-test')).not.toHaveText(`b. c.`);
        });
        await recipe.click_pause_baking();
        await expect_output(page, `b. c.`);
    });

    test("pause baking: the output is not updated until baking is resumed", async () => {
        await recipe.click_pause_baking();
        await recipe.input(`b.`);
        await page.waitForTimeout(1000);
        await expect_output(page, `a. c.`);
        await recipe.click_pause_baking();
        await expect_output(page, `b. c.`);
    });

    test("an unknown operation can be fixed", async () => {
        const json = recipe_of(page.url());
        json.recipe[0].operation = 'Search Modelz';
        await page.goto(`/#${link_of(json)}`);
        await page.reload();
        const fix = page.locator('[data-fix-ingredient-index="0"]');
        await expect(fix).toContainText('Unknown operation replaced by Nop: Search Modelz.');
        await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async location => {
            await expect(location.locator('.d-test')).toContainText('Unknown operation: Search Modelz', { timeout: 10000 });
        });
        await fix.getByRole('textbox').fill('Search Models');
        await fix.getByRole('button', { name: 'Fix' }).click();
        await expect(fix).toHaveCount(0);
        await expect_output(page, `a. c.`);
    });

    test("/docs lists the documentation of the operations", async () => {
        await page.goto('/docs');
        await expect(page.getByText('The **Search Models** operation').or(page.getByRole('heading', { name: 'Search Models' })).first()).toBeVisible({ timeout: 20000 });
    });
});
