import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };

// /headless with input a. and one Javascript ingredient for each code
async function run(page, ...codes: string[]) {
    const recipe = codes.map((code, index) => ({
        id: `js-${index}`, operation: 'Javascript', options: { ...COMMON_OPTIONS, height: 500, code, options: { X: 'b' } },
    }));
    await page.goto(`/headless#${compress({ version: 1, input: ['a.'], recipe })}%21`);
    return page.getByTestId('Headless-output');
}

test.describe("Javascript", () => {
    test("the code transforms the models, with its options", async ({ page }) => {
        const output = await run(page,
            'return input.map(part => [...part, { str: options.X }]);',
            'await new Promise(resolve => setTimeout(resolve, 50)); return [...input, [{ str: "c(1)" }]];');
        await expect(output).toHaveText('a. b. § c(1).', { timeout: 15000 });
    });

    test("an error is reported", async ({ page }) => {
        const output = await run(page, 'throw new Error("my error");');
        await expect(output).toContainText('my error', { timeout: 15000 });
    });

    test("the error is told with its line", async ({ page, browserName }) => {
        const output = await run(page, 'const x = 1;\n\n  foo(x);');
        await expect(output).toContainText(/ReferenceError: .*foo/, { timeout: 15000 });
        if (browserName !== 'webkit') {     // it does not say where
            await expect(output).toContainText('ine 3, column 3:');
        }
    });

    test("the code gets the default values of its options, as they are shown", async ({ page }) => {
        const code = 'if (options === "DESCRIBE") return ["Factor|number|n|10", "Flag|bool||true"];\n' +
            'return [[{ str: `got("${options.Factor}","${options.Flag}")` }]];';
        const recipe = [{ id: 'js', operation: 'Javascript', options: { ...COMMON_OPTIONS, height: 200, code, options: {} } }];
        const hash = compress({ version: 1, input: ['a.'], recipe });
        await page.goto(`/headless#${hash}%21`);
        await expect(page.getByTestId('Headless-output')).toHaveText('got("10","true").', { timeout: 15000 });
        await page.goto(`/#${hash}%21`);
        await expect(page.getByPlaceholder('n', { exact: true })).toHaveValue('10', { timeout: 15000 });
        await expect(page.getByTestId('OutputPanel')).toContainText('got("10","true")', { timeout: 15000 });
        await page.getByPlaceholder('n', { exact: true }).fill('11');
        await expect(page.getByTestId('OutputPanel')).toContainText('got("11","true")', { timeout: 15000 });
    });

    test("code without a return statement is reported", async ({ page }) => {
        const output = await run(page, 'input.length;');
        await expect(output).toContainText('The code returned nothing', { timeout: 15000 });
    });

    test("the code has nothing of the origin of the app", async ({ page }) => {
        const output = await run(page, 'const found = ["localStorage", "indexedDB", "caches", "BroadcastChannel", "Worker", "SharedWorker"].filter(x => globalThis[x])' +
            '.concat(URL.createObjectURL ? ["blob"] : [], ["serviceWorker", "storage"].filter(x => navigator[x])); return [[{ str: `has("${found.join(" ")}")` }]];');
        await expect(output).toHaveText('has("").', { timeout: 15000 });
    });

    test("a result that cannot be sent by the web worker is reported", async ({ page }) => {
        const output = await run(page, 'return [[() => 1]];');
        await expect(output).toContainText(/could not be cloned|can not be cloned/, { timeout: 15000 });
    });

    test("code that takes too long is stopped, and the recipe goes on", async ({ page }) => {
        const output = await run(page, 'while (true) {}', 'return input.map(part => [...part, { str: "b" }]);');
        await expect(output).toContainText('TIMEOUT 5 seconds (it can be increased with a Set Timeout ingredient)', { timeout: 20000 });
        await expect(output).not.toContainText('is not a function');    // the error is text for the next ingredient
    });

    test("code that takes too long is stopped also in the app, where it is first asked to describe itself", async ({ page }) => {
        const recipe = [
            { id: 'timeout', operation: 'Set Timeout', options: { ...COMMON_OPTIONS, seconds: 1 } },
            { id: 'endless', operation: 'Javascript', options: { ...COMMON_OPTIONS, height: 200, code: 'while (true) {}', options: {} } },
        ];
        await page.goto(`/#${compress({ version: 1, input: ['a.'], recipe })}%21`);
        await expect(page.getByText('TIMEOUT 1 seconds').first()).toBeVisible({ timeout: 15000 });
    });

    test("code that does not end when asked for its options is stopped if the recipe changes", async ({ page }) => {
        const js = (code: string) => `#${compress({ version: 1, input: ['a.'], recipe: [
            { id: 'timeout', operation: 'Set Timeout', options: { ...COMMON_OPTIONS, seconds: 100 } },
            { id: 'js', operation: 'Javascript', options: { ...COMMON_OPTIONS, height: 200, code, options: {} } }] })}%21`;
        await page.goto(`/${js('while (true) {}')}`);
        await expect(page.getByTestId('Operation')).toHaveCount(2, { timeout: 15000 });
        await page.waitForTimeout(1500);
        await page.evaluate(hash => { location.hash = hash; }, js('return [[{ str: "done" }]];'));
        await page.locator('body').press('r');
        await expect(page.getByTestId('OutputPanel')).toContainText('done', { timeout: 10000 });
    });

    test("Set Timeout changes the time limit, and Remove Errors drops its error", async ({ page }) => {
        const js = (id: string, code: string) => ({ id, operation: 'Javascript', options: { ...COMMON_OPTIONS, height: 500, code, options: {} } });
        const recipe = [
            { id: 'timeout', operation: 'Set Timeout', options: { ...COMMON_OPTIONS, seconds: 1 } },
            js('endless', 'while (true) {}'),
            { id: 'remove', operation: 'Remove Errors', options: { ...COMMON_OPTIONS, filter: '' } },
            js('last', 'return input.map(part => [...part, { str: "b" }]);'),
        ];
        await page.goto(`/headless#${compress({ version: 1, input: ['a.'], recipe })}%21`);
        await expect(page.getByTestId('Headless-output')).toHaveText('a. b.', { timeout: 15000 });
    });

    test("the app starts also if a registered operation cannot be updated", async ({ page }) => {
        // the token of GitHub is not sent to other sites
        const authorizations: (string | undefined)[] = [];
        await page.route('https://code.example/**', route => {
            authorizations.push(route.request().headers()['authorization']);
            return route.fulfill({ body: 'throw new Error("broken")', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
        });
        await page.addInitScript(() => {
            localStorage.setItem('github-api-token', 'secret');
            localStorage.setItem('operations-order', 'name');
            localStorage.setItem('registered-javascript', JSON.stringify({ '&js-user/Mine': {
                prefix: 'user', name: 'Mine', url: 'https://code.example/mine.js', code: 'throw new Error("broken")', doc: 'My doc', options: ['X|text|x|1'],
            } }));
        });
        await page.goto('/');
        await expect(page.getByTestId('OperationsPanel-list').getByRole('button', { name: '&js-user/Mine' })).toBeVisible({ timeout: 15000 });
        expect(authorizations).toEqual([undefined]);
    });

    for (const [reason, status, headers] of [
        ['too many requests', 403, { 'x-ratelimit-remaining': '0', 'access-control-expose-headers': 'X-RateLimit-Remaining' }],
        ['a private file', 404, {}],
    ] as const) {
        test(`no question on the token of GitHub when the app starts: ${reason}`, async ({ page }) => {
            const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
            const requests: string[] = [];
            await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net\/gh)\//, route => {
                requests.push(`${new URL(route.request().url()).host} ${route.request().headers()['authorization']}`);
                return route.fulfill({ status, body: '{"message": "refused"}', headers: { ...cors, ...headers } });
            });
            await page.addInitScript(() => {
                localStorage.setItem('privacy-policy', 'accepted');
                localStorage.setItem('github-api-token', 'secret');
                localStorage.setItem('operations-order', 'name');
                localStorage.setItem('registered-javascript', JSON.stringify({ '&js-user/Mine': {
                    prefix: 'user', name: 'Mine', url: 'https://api.github.com/repos/user/repo/contents/mine.js',
                    code: 'return input', doc: 'My doc', options: [],
                } }));
            });
            await page.goto('/');
            // the app starts, with the saved copy
            await expect(page.getByTestId('OperationsPanel-list').getByRole('button', { name: '&js-user/Mine' })).toBeVisible({ timeout: 15000 });
            await expect(page.getByText('Use your token to read this repository?')).toHaveCount(0);
            expect(requests).toContain('api.github.com undefined');
            expect(requests.filter(request => !request.endsWith(' undefined'))).toEqual([]);
        });
    }
});
