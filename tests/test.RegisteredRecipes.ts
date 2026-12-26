import {expect, test, type Page} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

// The updates of a recipe registered with a short link: it changes only if the user accepts
const RECIPE_FORMAT_VERSION = 2;    // of this app (tests cannot import it)
const DOMAIN = 'https://asp-chef.alviano.net';
const URL = `${DOMAIN}/s/mine#user/repo`;
const NAME = '&r/user/Mine';
const common = {stop: false, apply: true, show: true, readonly: false, hide_header: false};
// a recipe that adds an atom
const link = (atom: string) => `/#${compress({version: RECIPE_FORMAT_VERSION, input: [''], recipe: [
    {id: atom, operation: 'Search Models', options: {...common, rules: `${atom}.`, height: 100, number: 1}}]})}!`;
const old = {copies: {[RECIPE_FORMAT_VERSION]: {link: link('old')}}};
const nested = {id: 'mine', operation: 'Recipe', options: {...common, name: 'user/Mine', url: URL, locked: true, predicate_mapping: []}};

async function open(page: Page, saved: object | null = old, {recipe = [nested] as object[], is_private = false} = {}) {
    const github = {file: DOMAIN + link('new'), requests: 0, authorizations: [] as string[]};
    const headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'cache-control': 'no-store'};
    await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net\/gh)\//, route => {
        const authorization = route.request().headers()['authorization'];
        const preflight = route.request().method() === 'OPTIONS';
        if (!preflight) {
            github.requests++;
            if (authorization) github.authorizations.push(authorization);
        }
        return is_private && !authorization && !preflight ? route.fulfill({status: 404, body: '{"message": "Not Found"}', headers}) :
            route.fulfill({body: github.file, contentType: 'text/plain', headers});
    });
    await page.addInitScript(([name, url, saved]) => {
        localStorage.setItem('privacy-policy', 'accepted');
        localStorage.setItem('tour', 'done');
        localStorage.setItem('github-api-token', 'secret');
        if (saved && !localStorage.getItem('registered-recipes')) {
            localStorage.setItem('registered-recipes', JSON.stringify({[name as string]: {
                name: 'user/Mine', url, remappable_predicates: ['a'], doc: 'My doc', ...saved as object}}));
        }
    }, [NAME, URL, saved] as const);
    await page.goto(`/#${compress({version: RECIPE_FORMAT_VERSION, input: ['a.'], recipe})}%21`);
    return github;
}

const notice = (page: Page) => page.getByTestId('RegisteredUpdates');
const output = (page: Page) => page.getByTestId('OutputPanel-textarea');
const saved = (page: Page) => page.evaluate(name => JSON.parse(localStorage.getItem('registered-recipes'))?.[name], NAME);
const copy = async (page: Page) => (await saved(page))?.copies?.[RECIPE_FORMAT_VERSION];

test.describe('Updates of registered recipes', () => {
    test('the saved copy runs until the user accepts the update, also in the open recipe', async ({page}) => {
        const github = await open(page);
        await expect(notice(page)).toContainText(`${NAME} has an update.`, {timeout: 20000});
        await expect(notice(page).getByRole('link', {name: 'open the new one'})).toHaveAttribute('href', URL);
        await expect(output(page)).toContainText('old.', {timeout: 15000});
        expect(github.requests).toBe(1);        // the check: the run does not need the network

        github.file = DOMAIN + link('newer');   // what is accepted is what was found
        await notice(page).getByRole('button', {name: 'Update'}).click();
        await expect(notice(page)).toBeHidden();
        await expect(output(page)).toContainText('new.', {timeout: 15000});
        await expect(output(page)).not.toContainText('old.');
        expect(await copy(page)).toEqual({link: link('new')});
        expect(github.authorizations).toEqual([]);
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

        github.file = DOMAIN + link('newer');
        await page.reload();
        await expect(notice(page)).toBeVisible({timeout: 20000});
        expect((await copy(page)).link).toBe(link('old'));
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

    test('a recipe registered before copies were saved gets one, also beside the copy of another version', async ({page}) => {
        const other = {99: {link: '/#other!'}};
        const github = await open(page, {copies: other}, {recipe: []});
        await expect.poll(async () => (await saved(page))?.copies, {timeout: 20000}).toEqual({...other, [RECIPE_FORMAT_VERSION]: {link: link('new')}});
        await expect(notice(page)).toBeHidden();
        github.file = DOMAIN + link('newer');
        await page.reload();
        await expect(notice(page)).toContainText(`${NAME} has an update.`, {timeout: 20000});
    });

    test('the token reads a private short link only if the user agrees, and then at each start', async ({page}) => {
        const github = await open(page, old, {is_private: true});
        await expect(notice(page)).toContainText(`Cannot check ${NAME} for updates.`, {timeout: 20000});
        await expect(output(page)).toContainText('old.', {timeout: 15000});
        expect(github.authorizations).toEqual([]);
        await notice(page).getByRole('button', {name: 'Check with my token'}).click();
        await expect(notice(page)).toContainText(`${NAME} has an update.`);
        await page.reload();
        await expect(notice(page)).toContainText(`${NAME} has an update.`, {timeout: 20000});
        expect((await saved(page)).with_token).toBe(true);
    });

    test('something that is not a recipe does not replace the saved copy', async ({page}) => {
        const github = await open(page);
        github.file = `${DOMAIN}/#broken!`;
        await page.reload();
        await notice(page).getByRole('button', {name: 'Update'}).click({timeout: 20000});
        await expect(page.getByText('The saved version is still used')).toBeVisible();
        expect((await copy(page)).link).toBe(link('old'));
    });

    test('the recipe is saved when it is registered, and the ingredient keeps the short link', async ({page}) => {
        const github = await open(page, null, {recipe: [{...nested, options: {...nested.options, locked: false}}]});
        await expect(output(page)).toContainText('new.', {timeout: 20000});     // not registered: the short link is read
        await page.getByRole('button', {name: 'Register', exact: true}).click();
        await expect.poll(() => copy(page)).toEqual({link: link('new')});
        github.file = DOMAIN + link('newer');
        const before = page.url();
        await page.getByTestId('OperationsDetail-search').fill('&r/user/Mine');
        // on the hint of its key, that disappears when the button is pressed
        const hint = page.getByTestId('OperationsPanel-list').getByRole('button', {name: NAME}).first().locator('code');
        await expect(hint).toHaveText('[⏎]');
        const box = await hint.boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, {delay: 50});
        await expect(page).not.toHaveURL(before);       // added
        await page.waitForTimeout(1500);
        await expect(output(page)).not.toContainText('newer.');
        expect((await saved(page)).url).toBe(URL);
        expect(page.url().length).toBeLessThan(1500);
    });
});
