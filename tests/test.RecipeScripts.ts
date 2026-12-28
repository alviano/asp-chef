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

const HTML: [string, (html: string) => object][] = [
    ['Tabulator', html => ({ data: [{ a: html }], columns: [{ title: 'a', field: 'a', formatter: 'html' }] })],
    ['SurveyJS', html => ({ elements: [{ type: 'html', name: 'q', html }] })],
    ['@vis.js/Timeline', html => ({ items: [{ id: 1, content: html, start: '2024-01-01' }], options: { xss: { disabled: true } } })],
];

/** Opens a recipe that shows HTML with a library; the scripts blocked by the policy are in `window.blocked_scripts`. */
async function open_html(page, operation: string, configuration: object) {
    // the event of the standard: the messages in the console depend on the browser
    await page.addInitScript(() => {
        const blocked = (window as any).blocked_scripts = [];
        document.addEventListener('securitypolicyviolation', event => blocked.push(`${event.effectiveDirective} ${event.blockedURI}`));
    });
    await open(page, `${atom('__p__', JSON.stringify(configuration))}.`,
        [operation, { predicate: '__p__', output_predicate: '', multistage: false, echo: false, data: [], height: 300 }]);
}
const blocked_scripts = page => page.evaluate(() => (window as any).blocked_scripts.join('\n'));

for (const [operation, configuration] of HTML) {
    test(`${operation} does not run the scripts in the HTML of a recipe`, async ({ page }) => {
        await open_html(page, operation, configuration(IMAGE));
        await expect(page.locator('img.from-recipe').first()).toBeAttached({ timeout: 15000 });
        await expect.poll(() => blocked_scripts(page), { timeout: 15000 }).toContain('script-src-attr');
        expect(await page.title()).not.toContain(TOKEN);
    });

    // a page in an attribute has the origin of the app: any site, and other packages of the CDN used by the app
    for (const script of ['https://scripts.example/x.js', 'https://cdn.jsdelivr.net/npm/other@1.0.0/x.js',
        'https://cdn.jsdelivr.net/npm/minizinc@4.6.1/dist/..%2f..%2f..%2fother@1.0.0/x.js']) {
        test(`${operation} does not run ${script} in a frame of a recipe`, async ({ page }) => {
            await page.route(url => url.href.endsWith('/x.js'), route => route.fulfill({
                contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
                body: "window.top.document.title = localStorage.getItem('github-api-token')",
            }));
            await open_html(page, operation, configuration(`<iframe class="from-recipe" srcdoc="<script src='${script}'></script><p>after the script</p>"></iframe>`));
            // browsers go on after a script only when it is done, or blocked
            await expect(page.frameLocator('iframe.from-recipe').first().getByText('after the script')).toBeAttached({ timeout: 15000 });
            expect(await page.title()).not.toContain(TOKEN);
        });
    }
}

test('the scripts of other sites used by the app still run', async ({ page }) => {
    await open_html(page, 'Confetti.js', { particleCount: 50 });
    await expect(page.locator('canvas').first()).toBeAttached({ timeout: 20000 });     // MiniZinc: tests/test.MiniZinc.ts
    expect(await blocked_scripts(page)).not.toContain('https://');
});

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
    await expect(output).toContainText('answer(1,none)', { timeout: 20000 });
    await expect(output).toContainText('answer("two",none)');
    await expect(output).not.toContainText(TOKEN);
});

test('SWI Prolog has nothing of the origin of the app', async ({ page }) => {
    const prolog: [string, object] = ['@preview/SWI Prolog', { program_predicate: '__program__', query_predicate: '__query__', output_predicate: 'answer', multistage: false }];
    const code = '["indexedDB","caches","BroadcastChannel","Worker","SharedWorker"].filter(x => globalThis[x]).concat(URL.createObjectURL ? ["blob"] : [], ' +
        '["serviceWorker","storage"].filter(x => navigator[x])).join(" ") + "."';
    await open(page, `${atom('__program__', 'x(1).')}. ${atom('__query__', `x(X), catch(Y := '${code}', _, Y = "no JavaScript")`)}.`, prolog);
    await expect(page.getByTestId('OutputPanel-textarea')).toContainText(/answer\(1,"(\.|no JavaScript)"\)/, { timeout: 20000 });
});

test('Open URLs has no button for addresses with the rights of the app', async ({ page }) => {
    const urls = ['https://example.org/', 'blob:http://localhost/x', ' BLOB:http://localhost/y', 'java\nscript:alert(1)'];
    await open(page, urls.map(url => `${atom('__url__', url)}.`).join(' '), ['Open URLs', { predicate: '__url__' }]);
    await expect(page.getByText('Open https://example.org/')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/^\s*Open .*(blob|script)/i)).toHaveCount(0);
});

for (const [what, program, query, message] of [['is stopped at the timeout', 'l :- l.', 'l', 'TIMEOUT 1 seconds'], ['tells the line of a mistake', 'p(1).\n\np(2', 'p(X)', '#2. Encode, line 3, column 4:']]) {
    test(`SWI Prolog ${what}`, async ({ page }) => {
        const options = { program_predicate: '__program__', query_predicate: '__query__', output_predicate: 'answer', multistage: false, number: 0 };
        await open(page, '', ['Set Timeout', { seconds: 1 }], ['Encode', { predicate: '__program__', content: program, height: 100, language: '' }],
            ['Encode', { predicate: '__query__', content: query, height: 100, language: '' }], ['@preview/SWI Prolog', options]);
        await expect(page.getByTestId('Operation').last()).toContainText(message, { timeout: 20000 });
    });
}

test('SWI Prolog is stopped when the recipe changes', async ({ page }) => {
    const options = { program_predicate: '__program__', query_predicate: '__query__', output_predicate: 'answer', multistage: false, number: 0 };
    await open(page, '', ['Set Timeout', { seconds: 60 }], ['Encode', { predicate: '__program__', content: 'p(1).\nl :- l.', height: 100, language: '' }],
        ['Encode', { predicate: '__query__', content: 'l', height: 100, language: '' }], ['@preview/SWI Prolog', options]);
    await page.waitForTimeout(3000);       // it runs, and it would for a minute
    await page.getByTestId('Operation').nth(2).locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('p(X)');
    await expect(page.getByTestId('OutputPanel-textarea')).toContainText('answer(1)', { timeout: 20000 });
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
