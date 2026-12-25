// Recipes come from anyone (links): what they give to libraries must not run as a script of the page, which can read the
// API keys and tokens, and they must not use the token of GitHub without asking
import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';
import { Base64 } from 'js-base64';

const TOKEN = 'my-secret-token';
const IMAGE = '<img src="missing.png" class="from-recipe" onerror="document.title = localStorage.getItem(\'github-api-token\')">';
const atom = (predicate: string, content: string) => `${predicate}("${Base64.encode(content)}")`;

async function open(page, input: string, ...ingredients: [string, object][]) {
    await page.addInitScript((token) => {
        localStorage.setItem('github-api-token', token);
        localStorage.setItem('privacy-policy', 'accepted');
    }, TOKEN);
    const recipe = ingredients.map(([operation, options], index) => ({
        id: `id-${index}`, operation, options: { stop: false, apply: true, show: true, readonly: false, ...options },
    }));
    await page.goto(`/#${compress({ version: 1, input: [input], recipe })}%21`);
}

const HTML: [string, object][] = [
    ['Tabulator', { data: [{ a: IMAGE }], columns: [{ title: 'a', field: 'a', formatter: 'html' }] }],
    ['@preview/SurveyJS', { elements: [{ type: 'html', name: 'q', html: IMAGE }] }],
    ['@vis.js/Timeline', { items: [{ id: 1, content: IMAGE, start: '2024-01-01' }], options: { xss: { disabled: true } } }],
];
for (const [operation, configuration] of HTML) {
    test(`${operation} does not run the scripts in the HTML of a recipe`, async ({ page }) => {
        // the event of the standard: the messages in the console depend on the browser
        await page.addInitScript(() => {
            const blocked = (window as any).blocked_scripts = [];
            document.addEventListener('securitypolicyviolation', event => blocked.push(event.effectiveDirective));
        });
        await open(page, `${atom('__p__', JSON.stringify(configuration))}.`,
            [operation, { predicate: '__p__', output_predicate: '', multistage: false, echo: false, data: [], height: 300 }]);
        await expect(page.locator('img.from-recipe').first()).toBeAttached({ timeout: 15000 });
        await expect.poll(() => page.evaluate(() => (window as any).blocked_scripts), { timeout: 15000 }).toContain('script-src-attr');
        expect(await page.title()).not.toContain(TOKEN);
    });
}

test('links of a table do not run scripts', async ({ page }) => {
    const configuration = { data: [{ a: 'click me' }], columns: [{ title: 'a', field: 'a', formatter: 'link',
        formatterParams: { url: "javascript:void(document.title = localStorage.getItem('github-api-token'))" } }] };
    await open(page, `${atom('__p__', JSON.stringify(configuration))}.`, ['Tabulator', { predicate: '__p__', multistage: false, echo: false }]);
    await page.getByText('click me').click({ timeout: 15000 });
    await page.waitForTimeout(500);
    expect(await page.title()).not.toContain(TOKEN);
});

test('SWI Prolog answers, without access to the page', async ({ page }) => {
    const prolog: [string, object] = ['@preview/SWI Prolog', { program_predicate: '__program__', query_predicate: '__query__', output_predicate: 'answer', multistage: false }];
    const query = "x(X), catch((Y := eval(\"localStorage.getItem('github-api-token')\")), _, Y = none)";
    await open(page, `${atom('__program__', 'x(1). x("two").')}. ${atom('__query__', query)}.`, prolog);
    const output = page.getByTestId('OutputPanel-textarea');
    await expect(output).toContainText('answer(1,"none")', { timeout: 20000 });
    await expect(output).toContainText('answer("two","none")');
    await expect(output).not.toContainText(TOKEN);
});

test.describe('the token of GitHub', () => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

    /** GitHub, with a public repository and a private one: the requests with the token. */
    async function github(page) {
        const with_token: string[] = [];
        await page.route('https://api.github.com/**', route => {
            const { pathname } = new URL(route.request().url());
            const authorized = route.request().headers()['authorization'] === `Bearer ${TOKEN}`;
            if (authorized) with_token.push(pathname);
            return authorized || pathname.startsWith('/repos/user/public/')
                ? route.fulfill({ body: 'content', contentType: 'text/plain', headers: cors })
                : route.fulfill({ status: 404, json: { message: 'Not Found' }, headers: cors });
        });
        return with_token;
    }
    const file = (repository: string, name = 'a.txt'): [string, object] =>
        ['GitHub', { predicate: 'file', url: `https://github.com/user/${repository}/blob/main/${name}` }];
    const CONTENT = `file("${Base64.encode('content')}").`;

    test('is not used for public files', async ({ page }) => {
        const with_token = await github(page);
        await open(page, 'a.', file('public'));
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText(CONTENT, { timeout: 15000 });
        expect(with_token).toEqual([]);
    });

    test('is not asked for a missing short link of the public repository', async ({ page }) => {
        const with_token = await github(page);
        await open(page, 'a.', ['Recipe', { url: 'https://asp-chef.alviano.net/s/missing' }]);
        await expect(page.locator('body')).toContainText('Cannot load the short link (GitHub returned 404)', { timeout: 15000 });
        expect(with_token).toEqual([]);
    });

    test('is used if the user agrees, asked once for a repository', async ({ page }) => {
        const with_token = await github(page);
        await open(page, 'a.', file('private'), file('private', 'b.txt'));
        await expect(page.getByText('a file of user/private')).toBeVisible({ timeout: 15000 });
        expect(with_token).toEqual([]);
        await page.getByRole('button', { name: 'OK' }).click();
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText(CONTENT, { timeout: 15000 });
        expect(with_token).toEqual(['/repos/user/private/contents/a.txt', '/repos/user/private/contents/b.txt']);
    });

    test('is not used if the user refuses', async ({ page }) => {
        const with_token = await github(page);
        await open(page, 'a.', file('private'));
        await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 15000 });
        await expect(page.locator('body')).toContainText('Not Found', { timeout: 15000 });
        await expect(page.getByText('a file of user/private')).toBeHidden();
        expect(with_token).toEqual([]);
    });
});
