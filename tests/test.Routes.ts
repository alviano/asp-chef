import {expect, test} from '@playwright/test';
import {compress, uncompress} from 'dumbo-svelte/compress';
import {deflate} from 'pako';
import {Base64} from 'js-base64';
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

    test("a paused recipe is told, also when it is scrolled, and runs from the notice", async ({ page }) => {
        await recipe.input("a.");
        const notice = page.getByTestId("PausedNotice");
        await expect(notice).toBeHidden();
        await recipe.click_pause_baking();
        await expect(notice).toContainText("The recipe is paused");
        await expect(page.getByTestId("AspChef-baking-bar")).toContainText("Paused");
        for (let index = 0; index < 5; index++) await recipe.ingredient("Search Models");
        await page.getByTestId("Operation").last().scrollIntoViewIfNeeded();
        await expect(notice).toBeInViewport();
        await recipe.input("b.");
        await notice.getByRole("button", { name: "Run the recipe" }).click();
        await expect(notice).toBeHidden();
        await expect(page.getByTestId("OutputPanel-textarea")).toContainText("b.", { timeout: 15000 });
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

    test("/example opens an example of the documentation, that runs", async () => {
        await page.goto('/docs#Split');
        const link = page.getByRole('link', { name: 'Open an example' });
        await expect(link).toHaveAttribute('target', '_blank', { timeout: 15000 });     // the recipe of the user stays
        await page.goto(await link.getAttribute('href'));
        await expect(page.getByTestId('Operation').first()).toContainText('#1. Search Models', { timeout: 15000 });
        await expect(page.getByTestId('OutputPanel')).toContainText('player(alice)', { timeout: 15000 });
        await page.goto('/example/not-there');
        await expect(page.getByText('There is no example with this name.')).toBeVisible({ timeout: 15000 });
    });

    test("/docs lists the documentation of the operations", async () => {
        await page.goto('/docs');
        await expect(page.getByText('The **Search Models** operation').or(page.getByRole('heading', { name: 'Search Models' })).first()).toBeVisible({ timeout: 20000 });
    });

    test("/safe-open shows the error of a broken link as text, not as HTML (no XSS)", async () => {
        // the error of JSON.parse quotes the (short) text of the link in Chromium; Firefox and WebKit have other messages
        const link = Base64.fromUint8Array(deflate(Base64.encode('<b>x</b>'))) + '%21';
        await page.goto(`/safe-open#${link}`);
        await expect(page.locator('body')).toContainText(/"<b>x<\/b>" is not valid JSON|JSON\.parse: |JSON Parse error: /);
        await expect(page.locator('b')).toHaveCount(0);
    });

    test("/safe-open does not execute HTML from a crafted 'version' (no XSS)", async () => {
        // a link whose version is a string once threw "Invalid version of the recipe: <string>", with the whole
        // string in the message: a crafted <img onerror> ran scripts in the page. The message no longer echoes the
        // value, and the error is shown as text (not written as HTML); neither alone must let the payload run.
        const payload = '<img src=x onerror="window.__xss = true">';
        let dialog = false;
        page.on('dialog', d => { dialog = true; d.dismiss().catch(() => { /* ignore */ }); });
        await page.goto(`/safe-open#${compress({ version: payload })}%21`);
        await expect(page.locator('body')).toContainText('Invalid version of the recipe');
        await expect(page.locator('body')).not.toContainText(payload);   // the value is not echoed
        await expect(page.locator('img')).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss ?? false)).toBe(false);
        expect(dialog).toBe(false);
    });

    test("/open shows the error of a broken link as text, not as HTML (no XSS)", async () => {
        const payload = '<img src=x onerror="window.__xss = true">';
        let dialog = false;
        page.on('dialog', d => { dialog = true; d.dismiss().catch(() => { /* ignore */ }); });
        await page.goto(`/open#;${compress({ version: payload })}%21`);
        await expect(page.locator('body')).toContainText('Invalid version of the recipe');
        await expect(page.locator('img')).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss ?? false)).toBe(false);
        expect(dialog).toBe(false);
    });
});
