import {expect, test, type Page} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

// The updates of a registered JavaScript operation: its code changes only if the user accepts
const API = 'https://api.github.com/repos/user/repo/contents/mine.js';
const NAME = '&js-user/Mine';
const code = (atom: string, name = 'Mine') =>
    `if (options === 'DESCRIBE') return {name: '${name}', doc: 'My doc', options: []}; return input.map(part => [...part, {str: '${atom}'}]);`;

// GitHub with one file, private or not; the requests with the token are in `authorizations`
async function open(page: Page, saved: Record<string, unknown> = {}, is_private = false) {
    const github = {file: code('new'), requests: 0, authorizations: [] as string[]};
    const cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'};
    await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net\/gh)\//, route => {
        const authorization = route.request().headers()['authorization'];
        if (route.request().method() !== 'OPTIONS') {
            github.requests++;
            if (authorization) github.authorizations.push(authorization);
        }
        return is_private && !authorization && route.request().method() !== 'OPTIONS' ? route.fulfill({status: 404, body: '{"message": "Not Found"}', headers: cors}) :
            route.fulfill({body: github.file, contentType: 'text/plain', headers: {...cors, 'cache-control': 'no-store'}});
    });
    await page.addInitScript(([name, url, old, saved]) => {
        localStorage.setItem('privacy-policy', 'accepted');
        localStorage.setItem('tour', 'done');
        localStorage.setItem('github-api-token', 'secret');
        if (!localStorage.getItem('registered-javascript')) {
            localStorage.setItem('registered-javascript', JSON.stringify({[name as string]: {
                prefix: 'user', name: 'Mine', url, code: old, doc: 'My doc', options: [], ...saved as object}}));
        }
    }, [NAME, API, code('old'), saved] as const);
    const recipe = [{id: 'mine', operation: NAME, options: {stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 200, code: '', options: {}}}];
    await page.goto(`/#${compress({version: 1, input: ['a.'], recipe})}%21`);
    return github;
}

const notice = (page: Page) => page.getByTestId('RegisteredUpdates');
const output = (page: Page) => page.getByTestId('OutputPanel-textarea');
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('registered-javascript')));

test.describe('Updates of registered operations', () => {
    test('the saved code is used until the user accepts the update, also in the open recipe', async ({page}) => {
        const github = await open(page);
        await expect(notice(page)).toContainText(`${NAME} has an update.`, {timeout: 20000});
        await expect(notice(page).getByRole('link')).toHaveAttribute('href', 'https://github.com/user/repo/commits/HEAD/mine.js');
        await expect(output(page)).toContainText('old.', {timeout: 15000});
        expect((await saved(page))[NAME].code).toBe(code('old'));

        github.file = code('newer');    // what is accepted is what was found
        await notice(page).getByRole('button', {name: 'Update'}).click();
        await expect(notice(page)).toBeHidden();
        await expect(output(page)).toContainText('new.', {timeout: 15000});
        expect((await saved(page))[NAME].code).toBe(code('new'));
        expect(github.authorizations).toEqual([]);
    });

    test('an update can change the name of the operation, also in the open recipe', async ({page}) => {
        const github = await open(page);
        github.file = code('renamed', 'Yours');
        await page.reload();
        await expect(notice(page)).toBeVisible({timeout: 20000});
        await notice(page).getByRole('button', {name: 'Update'}).click();
        await expect(output(page)).toContainText('renamed.', {timeout: 15000});
        expect(Object.keys(await saved(page))).toEqual(['&js-user/Yours']);
    });

    test('what was done before an update cannot be undone: it is about the old operation', async ({page}) => {
        const github = await open(page);
        github.file = code('renamed', 'Yours');
        await page.reload();
        await expect(notice(page)).toBeVisible({timeout: 20000});
        await page.getByTestId('IngredientHeader-menu').click();
        await page.getByTestId('IngredientHeader-duplicate').click();
        const names = page.getByTestId('Operation').locator('h5').filter({hasText: '#'});
        await expect(names).toHaveText([/#1. &js-user.Mine/, /#2. &js-user.Mine/]);
        await notice(page).getByRole('button', {name: 'Update'}).click();
        await expect(names).toHaveText([/#1. &js-user.Yours/, /#2. &js-user.Yours/]);
        await expect(output(page)).toContainText('renamed.', {timeout: 15000});
        await page.keyboard.press('ControlOrMeta+z');
        await page.waitForTimeout(500);
        await expect(names).toHaveText([/#1. &js-user.Yours/, /#2. &js-user.Yours/]);
        await expect(page.getByTestId('UndoNotice')).toHaveCount(0);
    });

    test('the notice to undo does not cover the one of the updates', async ({page}) => {
        await open(page);
        await expect(notice(page)).toBeVisible({timeout: 20000});
        await page.getByTestId('IngredientHeader-menu').click();
        await page.getByTestId('IngredientHeader-remove').click();
        const undo = page.getByTestId('UndoNotice');
        for (const width of [390, 900, 1440]) {
            await page.setViewportSize({width, height: 800});
            await expect(async () => {      // on a phone it is another one
                const [above, below] = [await undo.boundingBox({timeout: 1000}), await notice(page).boundingBox()];
                expect(above.y + above.height).toBeLessThanOrEqual(below.y);
            }).toPass({timeout: 5000});
        }
    });

    test('a skipped update is not proposed again, the next one is', async ({page}) => {
        const github = await open(page);
        await notice(page).getByRole('button', {name: 'Skip this one'}).click({timeout: 20000});
        await expect(notice(page)).toBeHidden();
        const requests = github.requests;
        await page.reload();
        await expect(output(page)).toContainText('old.', {timeout: 20000});
        await expect.poll(() => github.requests).toBeGreaterThan(requests);
        await page.waitForTimeout(500);
        await expect(notice(page)).toBeHidden();

        github.file = code('newer');
        await page.reload();
        await expect(notice(page)).toBeVisible({timeout: 20000});
        expect((await saved(page))[NAME].code).toBe(code('old'));
    });

    test('a version that is kept is not checked anymore', async ({page}) => {
        const github = await open(page);
        await notice(page).getByRole('button', {name: 'Keep this version'}).click({timeout: 20000});
        const requests = github.requests;
        await page.reload();
        await expect(output(page)).toContainText('old.', {timeout: 20000});
        await page.waitForTimeout(1500);
        await expect(notice(page)).toBeHidden();
        expect(github.requests).toBe(requests);
    });

    test('the token reads a private file only if the user agrees, and then at each start', async ({page}) => {
        const github = await open(page, {}, true);
        await expect(notice(page)).toContainText(`Cannot check ${NAME} for updates.`, {timeout: 20000});
        await expect(output(page)).toContainText('old.', {timeout: 15000});
        expect(github.authorizations).toEqual([]);
        await notice(page).getByRole('button', {name: 'Check with my token'}).click();
        await expect(notice(page)).toContainText(`${NAME} has an update.`);
        expect(github.authorizations.length).toBeGreaterThan(0);

        await page.reload();
        await expect(notice(page)).toContainText(`${NAME} has an update.`, {timeout: 20000});
        await notice(page).getByRole('button', {name: 'Update'}).click();
        await expect(notice(page)).toBeHidden();
        expect((await saved(page))[NAME]).toMatchObject({code: code('new'), with_token: true});
        await page.reload();
        await expect(output(page)).toContainText('new.', {timeout: 20000});
        await expect(notice(page)).toBeHidden();
    });

    test('an update is saved also if the recipe runs its code in the meantime', async ({page}) => {
        const github = await open(page);
        github.file = code('new').replace("'DESCRIBE')", "'DESCRIBE' && await new Promise(resolve => setTimeout(() => resolve(true), 3000)))");
        await page.reload();
        await notice(page).getByRole('button', {name: 'Update'}).click({timeout: 20000});
        const skip = page.getByTestId('IngredientHeader-skip').first();
        for (let i = 0; i < 4; i++) {       // the recipe runs again
            await skip.click();
            await page.waitForTimeout(500);
        }
        await expect(notice(page)).toBeHidden();
        await expect(output(page)).toContainText('new.', {timeout: 15000});
    });

    test('code that fails does not replace the saved one', async ({page}) => {
        const github = await open(page);
        github.file = 'throw new Error("broken")';
        await page.reload();
        await notice(page).getByRole('button', {name: 'Update'}).click({timeout: 20000});
        await expect(page.getByText('The saved version is still used')).toBeVisible();
        expect((await saved(page))[NAME].code).toBe(code('old'));
    });

    test('the token allowed to register a private file is used to check it, with no question', async ({page}) => {
        const github = await open(page, {}, true);
        const recipe = [{id: 'register', operation: '@config/Register Javascript', options: {stop: false, apply: true, show: true, readonly: false, hide_header: false, local: '', url: API, prefix: 'user'}}];
        await expect(notice(page)).toBeVisible({timeout: 20000});
        await page.goto(`/#${compress({version: 1, input: ['a.'], recipe})}%21`);
        await page.reload();
        await page.getByRole('button', {name: 'Register', exact: true}).click({timeout: 20000});
        await expect(page.getByText('Use your token to read this repository?')).toBeVisible();
        expect(github.authorizations).toEqual([]);
        await page.getByRole('dialog').getByRole('button', {name: /^(yes|ok|confirm)/i}).click();
        await expect.poll(async () => (await saved(page))[NAME]).toMatchObject({code: code('new'), with_token: true});

        github.file = code('newer');
        await page.reload();
        await expect(notice(page)).toContainText(`${NAME} has an update.`, {timeout: 20000});
        await expect(page.getByText('Use your token to read this repository?')).toHaveCount(0);
    });
});
