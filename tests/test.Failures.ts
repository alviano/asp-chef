import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';
import {TestRecipe, with_d_test_elements} from "./utils.js";

/*
 * What the app does when something fails (a file that cannot be loaded, a server that is down, a broken link), or
 * when the recipe changes while it is running.
 */

function link_of(input: string, recipe: unknown[] = []) {
    return compress({ version: 1, input: [input], recipe }) + '%21';
}

const CLINGO_WASM = /\/clingo[^/]*\.wasm(?!.*\burl\b)/;    // its name has a hash in the build; ?url: the development server gives the address of a file

async function expect_output(page, output: string | RegExp, timeout = 15000) {
    await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async location => {
        await expect(location.locator('.d-test')).toHaveText(output, { timeout });
    });
}

test.describe("Failures", () => {
    // the tests are independent, and some wait for timeouts: they run in parallel
    test.describe.configure({ mode: 'parallel' });

    test("an ingredient edited while it is running is computed again", async ({ page }) => {
        const requests: string[] = [];
        await page.route('https://cdn.jsdelivr.net/**', async route => {
            const file = route.request().url().split('/').pop();
            requests.push(file);
            await new Promise(resolve => setTimeout(resolve, file === 'A.txt' ? 3000 : 0));
            await route.fulfill({ body: file, headers: { 'access-control-allow-origin': '*' } });
        });
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        await recipe.ingredient('npm', async ingredient => {
            await ingredient.getByTestId('npm-url').fill('https://cdn.jsdelivr.net/A.txt');
            await expect.poll(() => requests).toEqual(['A.txt']);
            await ingredient.getByTestId('npm-url').fill('https://cdn.jsdelivr.net/B.txt');
        });
        await expect_output(page, `a. __base64__("${btoa('B.txt')}").`);
        expect(requests).toEqual(['A.txt', 'B.txt']);
    });

    test("the recipe runs also if the interface of an ingredient cannot be loaded", async ({ page }) => {
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        await recipe.complete_baking();
        // what a static host answers for the files of a previous version of the app
        await page.route(/\/(operations\/Union\.svelte|_app\/immutable\/(chunks|nodes)\/)/, route =>
            route.fulfill({ contentType: 'text/html', body: '<html></html>' }));
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Union', exact: true }).click();
        await expect(page.getByTestId('LazyOperation-error')).toContainText('Cannot load the interface of Union');
        await recipe.complete_baking();
        await recipe.input('b.');
        await expect_output(page, 'b.');
    });

    test("a link whose ingredients have no id, or the same id, is opened", async ({ page }) => {
        const ingredient = (id?: string) => ({
            id, operation: 'Union', options: {
                stop: false, apply: true, show: true, readonly: false, hide_header: false,
                height: 100, rules: 'a.', decode_predicate: '__base64__', echo_encoded_content: false,
            },
        });
        const recipe = [ingredient(), ingredient(), ingredient('x'), ingredient('x')];
        await page.goto(`/#${compress({ version: 1, input: ['a.'], recipe })}%21`);
        await expect(page.getByTestId('Operation')).toHaveCount(4);
        await expect_output(page, 'a.');
    });

    test("an ingredient whose interface fails does not take down the page, and can be removed", async ({ page }) => {
        const options = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
        // without at_terms, which its interface needs
        const recipe = [{ id: 'x', operation: 'Introspection Terms', options }, { id: 'y', operation: 'Union', options: {
            ...options, height: 100, rules: 'a.', decode_predicate: '__base64__', echo_encoded_content: false,
        } }];
        await page.goto(`/#${compress({ version: 1, input: ['a.'], recipe })}%21`);
        await expect(page.getByTestId('LazyOperation-failed')).toContainText('The interface of Introspection Terms failed', { timeout: 15000 });
        await expect(page.getByTestId('Operation')).toHaveCount(1);
        await page.getByRole('button', { name: 'Accept and close' }).click();
        await page.getByRole('button', { name: 'Remove ingredient' }).click();
        await expect(page.getByTestId('LazyOperation-failed')).toHaveCount(0);
        await expect_output(page, 'a.');
    });

    for (const [name, link] of [
        ['corrupted', 'garbage%21'],
        ['truncated', link_of('a.').slice(0, -10)],
        ['malformed', compress({ version: 1, input: ['a.'], recipe: 'x' }) + '%21'],
        ['wrong input', compress({ version: 1, encode_input: true, input: ['a.'], recipe: [] }) + '%21'],
        ['missing options', compress({ version: 1, input: ['a.'], recipe: [{ id: 'x', operation: 'Union' }] }) + '%21'],
    ]) {
        test(`a ${name} link is reported, and the app works`, async ({ page }) => {
            await page.goto(`/#${link}`);
            await expect(page.getByText('Cannot open the recipe of this link')).toBeVisible({ timeout: 15000 });
            await page.getByRole('button').filter({ hasText: 'Accept and close' }).click();
            await page.getByTestId('OperationsDetail-search').fill('TEST-3faf3fb6-5c02-451a-be19-2a55708d5194');
            await page.getByTestId('OperationsDetail-search').fill('');
            await page.getByTestId("InputPanel-textarea").getByRole('textbox').fill('b.');
            await expect_output(page, 'b.');
        });

        test(`/headless reports a ${name} link`, async ({ page }) => {
            await page.goto(`/headless#${link}`);
            await expect(page.getByTestId('Headless-error')).toContainText('Cannot run the recipe of this link', { timeout: 15000 });
        });
    }

    for (const [operation, content, message] of [
        ['Markdown', 'Hello {{ #show X : say(X) }}', /error: expected one of/],      // no final dot
        ['Chart.js', 'type: {{ #show X : say(X) }}', /error: expected one of/],
    ] as const) {
        test(`an error in the content of ${operation} is shown on the ingredient, until it is fixed`, async ({ page }) => {
            const recipe = await TestRecipe.create(page);
            await recipe.input('say("you").');
            await recipe.encode(content, true, operation === 'Markdown' ? '__base64__' : '__chart__');
            const ingredient = await recipe.ingredient(operation);
            if (operation === 'Chart.js') {
                await recipe.complete_baking();     // the error must last after the run that follows
                await ingredient.getByPlaceholder('predicate').fill('__chart__');
            }
            await expect(ingredient.getByRole('heading', { name: 'Errors', exact: true })).toBeVisible({ timeout: 10000 });
            await expect(ingredient).toContainText(message);
            await page.waitForTimeout(1500);        // the recipe may run again: the error is still there
            await expect(ingredient).toContainText(message);
            await expect(page.getByTestId('OutputPanel').getByText('1 error')).toBeVisible();
            if (operation === 'Markdown') {
                await page.getByTestId('Encode-content').getByRole('textbox').fill('Hello {{ #show X : say(X). }}');
                await expect(ingredient.getByTestId('Markdown-output')).toHaveText('Hello you', { timeout: 10000 });
                await expect(ingredient.getByRole('heading', { name: 'Errors', exact: true })).toHaveCount(0);
            }
        });
    }

    test("the error of an ingredient is not replaced by those of the next ones", async ({ page }) => {
        const recipe = await TestRecipe.create(page);
        await recipe.input('a. § b.');
        await recipe.search_models(':- a.');
        await recipe.search_models('c.');
        await expect_output(page, 'Stopped at #1. Search Models. Error: Expecting 1 models, found 0.');
        await expect(page.getByTestId('Operation').nth(1)).toContainText('Not run');
        await expect(page.getByTestId('Operation').nth(0).getByRole('heading', { name: 'Errors', exact: true })).toBeVisible();
        await expect(page.getByTestId('Operation').nth(1).getByRole('heading', { name: 'Errors', exact: true })).toHaveCount(0);
    });

    test("the error of a broken link is shown as text, not as HTML (no XSS)", async ({ page }) => {
        // the error of JSON.parse quotes the (short) text of the link in Chromium; Firefox and WebKit have other messages
        const { deflate } = await import('pako');
        const link = Buffer.from(deflate(btoa('<b>x</b>'))).toString('base64') + '%21';
        for (const route of ['/', '/headless']) {
            await page.goto('about:blank');
            await page.goto(`${route}#${link}`);
            await expect(page.locator('body')).toContainText(/"<b>x<\/b>" is not valid JSON|JSON\.parse: |JSON Parse error: /, { timeout: 15000 });
            await expect(page.locator('b', { hasText: /^x$/ })).toHaveCount(0);
        }
    });

    test("loading clingo does not count toward the timeout", async ({ page }) => {
        await page.context().route(CLINGO_WASM, async route => {
            await new Promise(resolve => setTimeout(resolve, 6500));    // the timeout is 5 seconds
            await route.continue();
        });
        await page.goto(`/headless#${link_of('a.')}`);
        await expect(page.getByTestId('Headless-output')).toHaveText('a.', { timeout: 25000 });
    });

    test("clingo is loaded once, also if the recipe runs while it is loading", async ({ page }) => {
        let requests = 0;
        await page.context().route(CLINGO_WASM, async route => {
            requests++;
            await new Promise(resolve => setTimeout(resolve, 3000));
            await route.continue();
        });
        await page.goto(`/headless#${link_of('b.')}`);
        await expect(page.getByTestId('Headless-output')).toHaveText('b.', { timeout: 15000 });
        expect(requests).toBe(1);
    });

    test("clingo that cannot be loaded is reported, and loaded by the next run", async ({ page }) => {
        await page.context().route(CLINGO_WASM, route => route.abort());
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        await expect_output(page, /Cannot load clingo/);
        await page.context().unroute(CLINGO_WASM);
        await recipe.input('b.');
        await expect_output(page, 'b.');
    });

    test("a program that takes too long is stopped, and clingo works again", async ({ page }) => {
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        await recipe.search_models('{x(1..60)}. :- #sum{X,X : x(X)} != 911. :- #count{X : x(X)} != 31. p(X,Y,Z,W) :- X=1..300, Y=1..300, Z=1..300, W=1..300.');
        await expect_output(page, /TIMEOUT 5 seconds/, 25000);
        await page.getByTestId('SearchModels-rules').getByRole('textbox').fill('c.');
        await expect_output(page, 'a. c.');
    });

    test("a run stopped by a change of the recipe does not show an error", async ({ page }) => {
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        await recipe.search_models('{x(1..60)}. :- #sum{X,X : x(X)} != 911. :- #count{X : x(X)} != 31. p(X,Y,Z,W) :- X=1..300, Y=1..300, Z=1..300, W=1..300.');
        await page.waitForTimeout(2000);    // clingo is running
        await page.evaluate(() => {         // everything shown in the output from now on
            const panel = document.querySelector('[data-testid="OutputPanel-textarea"]');
            (window as any).shown = '';
            new MutationObserver(() => { (window as any).shown += (panel as HTMLElement).innerText + '\n'; }).observe(panel, { subtree: true, childList: true, characterData: true });
        });
        await page.getByTestId('SearchModels-rules').getByRole('textbox').fill('c.');
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText('c.', { timeout: 15000 });
        expect(await page.evaluate(() => (window as any).shown)).not.toMatch(/terminated|Error/);
    });

    test("an error in Lua code is reported, and clingo works again", async ({ page }) => {
        const recipe = await TestRecipe.create(page);
        await recipe.input('a.');
        await recipe.search_models('#script (lua)\nfunction f() error("boom") end\n#end.\nb(@f()).');
        await expect_output(page, /Line 2, column 1:[\s\S]*error calling f: boom/);
        await page.getByTestId('SearchModels-rules').getByRole('textbox').fill('c.');
        await expect_output(page, 'a. c.');
    });

    test("a remote clingo server that is down is reported", async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('clingo-remote-on', 'true');
            localStorage.setItem('server-url', 'http://localhost:1');
        });
        await page.goto(`/headless#${link_of('a.')}`);
        await expect(page.getByTestId('Headless-output')).toContainText('The remote clingo server http://localhost:1 failed', { timeout: 15000 });
    });

    test("the filter of operations accepts any text", async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', error => {
            if (!/ServiceWorker/.test(error.message)) {     // not available in the dev server
                errors.push(error.message);
            }
        });
        await TestRecipe.create(page);
        const buttons = page.getByTestId('OperationsPanel-list').locator('.operation-button');
        const search = page.getByTestId('OperationsDetail-search');
        await search.fill('^search m');     // a regular expression
        await expect(buttons).toHaveText([/Search Models/]);
        await search.fill('(');             // not a regular expression
        await expect(buttons).toHaveCount(0);
        await search.fill('');
        await expect(buttons.filter({ hasText: 'Search Models' })).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test("in the filter of operations, digits add operations and Alt+digit types them", async ({ page }) => {
        await TestRecipe.create(page);
        const buttons = page.getByTestId('OperationsPanel-list').locator('.operation-button');
        const search = page.getByTestId('OperationsDetail-search');
        const ingredients = page.locator('#recipe_ingredients').getByText('Search Models');

        await search.fill('ab');
        await search.press('ArrowLeft');
        await search.press('Alt+Digit1');       // at the cursor
        await search.press('Alt+Digit0');
        await expect(search).toHaveValue('a10b');
        await expect(buttons).toHaveCount(0);   // the list is filtered with the new text
        await search.press('ControlOrMeta+a');
        await search.press('Alt+Digit2');       // on the selection
        await expect(search).toHaveValue('2');

        await search.fill('^search m|^nop$');
        await expect(buttons).toHaveCount(2);
        const before = page.url();
        await search.press('Digit1');
        await expect(search).toHaveValue('^search m|^nop$');
        await expect(page).not.toHaveURL(before);
        await expect(ingredients.first()).toBeVisible();
    });
});
