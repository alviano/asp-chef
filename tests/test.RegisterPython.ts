import { expect, type Page, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

const OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const LOADED = { timeout: 60000 };      // Python comes from its CDN
const NAME = '&py-user/Mine';
const API = 'https://api.github.com/repos/user/repo/contents/mine.py';

const python = (atom: string, name = 'Mine') => `if options == "DESCRIBE":
    return {"name": "${name}", "doc": "My **doc**", "options": ["Factor|number|n|10", "Flag|bool||true"]}
return [[*model, {"str": f'${atom}({options["Factor"]},"{options["Flag"]}")'}] for model in input]`;
const saved = (code: string, name = 'Mine') => ({ [`&py-user/${name}`]: { prefix: 'user', name, url: API, code, doc: 'My doc', options: ['Factor|number|n|10', 'Flag|bool||true'] } });
const link = (recipe: { operation: string, options?: object }[], input = 'a.') => compress({ version: 2, input: [input],
    recipe: recipe.map(({ operation, options }, i) => ({ id: `i-${i}`, operation, options: { ...OPTIONS, ...options } })) }) + '%21';
const MINE = { operation: NAME, options: { height: 200, code: '', options: {} } };

/** The app with some registered operations, and GitHub with one file. */
async function open(page: Page, hash: string, registered: { python?: object, javascript?: object } = {}, file = python('new')) {
    await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net\/gh)\//, route =>
        route.fulfill({ body: file, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }));
    await page.addInitScript(registered => {
        localStorage.setItem('privacy-policy', 'accepted');
        localStorage.setItem('tour', 'done');
        localStorage.setItem('operations-order', 'name');
        for (const [language, operations] of Object.entries(registered)) {
            if (!localStorage.getItem(`registered-${language}`)) {
                localStorage.setItem(`registered-${language}`, JSON.stringify(operations));
            }
        }
    }, registered);
    await page.goto(`/#${hash}`);
}

const storage = (page: Page, language: string) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}'), `registered-${language}`);
const output = (page: Page) => page.getByTestId('OutputPanel-textarea');
const local = (code: string) => `__local__("${Buffer.from(code).toString('base64')}").`;
const REGISTER = { operation: '@config/Register Python', options: { local: '__local__', url: '__url__', prefix: 'user' } };
async function register(page: Page) {
    await expect(output(page)).toContainText('__local__', { timeout: 20000 });      // the input is there
    await page.getByRole('button', { name: 'Register', exact: true }).click();
}

test.describe('Registered Python operations', () => {
    test.describe.configure({ mode: 'parallel', timeout: 90000 });

    test('code is registered apart from JavaScript, and used as an operation, also in the next visit', async ({ page }) => {
        await open(page, link([REGISTER], local(python('got'))));
        await register(page);
        await expect.poll(async () => Object.keys(await storage(page, 'python')), LOADED).toEqual([NAME]);
        expect(await storage(page, 'javascript')).toEqual({});     // version 1 would run it as JavaScript

        await page.goto(`/#${link([MINE])}`);
        await page.reload();
        await expect(output(page)).toContainText('got(10,"True").', LOADED);
        await page.getByPlaceholder('n', { exact: true }).fill('7');
        await expect(output(page)).toContainText('got(7,"True").', LOADED);
        await page.getByRole('button', { name: 'Show code' }).click();
        await expect(page.getByTestId('Python-code')).toContainText('"DESCRIBE"');
        await expect(page.getByTestId('Python-code').locator('.cm-content')).toHaveAttribute('aria-readonly', 'true');
        await expect(page.getByTestId('OperationsPanel-list').getByRole('button', { name: NAME })).toBeVisible();
    });

    test('it is added to the recipe from the list, next to a JavaScript one with the same name', async ({ page }) => {
        const javascript = { '&js-user/Mine': { prefix: 'user', name: 'Mine', url: 'data:,', code: 'return input.map(model => [...model, {str: "js"}]);', doc: '', options: [] } };
        await open(page, link([]), { python: saved(python('py')), javascript }, python('py'));
        const list = page.getByTestId('OperationsPanel-list');
        await list.getByRole('button', { name: NAME }).click({ timeout: 20000 });
        await expect(output(page)).toContainText('py(10,"True").', LOADED);
        await list.getByRole('button', { name: '&js-user/Mine' }).click();
        await expect(output(page)).toContainText('js.', { timeout: 15000 });
        await expect(output(page)).toContainText('py(10,"True").');
    });

    test('its code changes only if the user accepts, also in the open recipe', async ({ page }) => {
        await open(page, link([MINE]), { python: saved(python('old')) }, python('new', 'Yours'));
        const notice = page.getByTestId('RegisteredUpdates');
        await expect(notice).toContainText(`${NAME} has an update.`, { timeout: 20000 });
        await expect(output(page)).toContainText('old(10,"True").', LOADED);
        expect((await storage(page, 'python'))[NAME].code).toBe(python('old'));
        await notice.getByRole('button', { name: 'Update' }).click();
        await expect(output(page)).toContainText('new(10,"True").', LOADED);
        expect(Object.keys(await storage(page, 'python'))).toEqual(['&py-user/Yours']);
        expect(await storage(page, 'javascript')).toEqual({});
    });

    test('code that fails, or with no name, is not registered', async ({ page }) => {
        await open(page, link([REGISTER], local('x = 1\nraise ValueError("broken")')));
        await register(page);
        await expect(page.getByText('ValueError: broken (line 2 of the code)').first()).toBeVisible(LOADED);
        await page.goto(`/#${link([REGISTER], local('return input'))}`);
        await page.reload();
        await register(page);
        await expect(page.getByText('The code does not give its name').first()).toBeVisible(LOADED);
        expect(await storage(page, 'python')).toEqual({});
    });

    test('a click with nothing to register says so', async ({ page }) => {
        await open(page, link([REGISTER]));
        await expect(output(page)).toContainText('a.', { timeout: 20000 });
        await page.getByRole('button', { name: 'Register', exact: true }).click();
        await expect(page.getByText('Nothing to register').first()).toBeVisible();
    });

    test('Unregister Python leaves the JavaScript operations', async ({ page }) => {
        const javascript = { '&js-user/Mine': { prefix: 'user', name: 'Mine', url: 'data:,', code: 'return input;', doc: '', options: [] } };
        await open(page, link([{ operation: '@config/Unregister Python' }]), { python: { ...saved(python('x')), ...saved(python('x', 'Other'), 'Other') }, javascript }, python('x'));
        const buttons = page.getByRole('button', { name: 'Unregister', exact: true });
        await expect(buttons).toHaveCount(2, { timeout: 20000 });
        await buttons.first().click();
        await expect(buttons).toHaveCount(1);
        expect(Object.keys(await storage(page, 'python'))).toHaveLength(1);
        expect(Object.keys(await storage(page, 'javascript'))).toEqual(['&js-user/Mine']);
    });
});
