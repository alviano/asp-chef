import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';
import { load } from 'js-yaml';
import { readFileSync } from 'node:fs';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

// a recipe with `operation` and the configuration of a server whose key is registered: the requests with a key, to any site
async function open(page, operation: string, server: string, endpoint: string, content: string) {
    const requests: string[] = [];
    await page.route(url => !['localhost', '127.0.0.1'].includes(url.hostname) || url.port === '11434', route => {
        if (route.request().headers()['authorization']) {
            requests.push(`${route.request().headers()['authorization']} ${route.request().url()}`);
        }
        return route.fulfill({ headers: CORS, json: { id: 'x', object: 'chat.completion', created: 1, model: 'm',
            choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] } });
    });
    await page.addInitScript((server) => sessionStorage.setItem('@LLMs/API keys', JSON.stringify({ [server]: 'gsk_KEY' })), server);   // not only the keys sk-... of OpenAI and OpenRouter
    const recipe = [
        { id: 'config', operation: '@LLMs/Config', options: { ...COMMON_OPTIONS, server_type: 'OpenAI', server, endpoint, model: 'm', temperature: 0, predicate: '__llms_config__' } },
        { id: 'operation', operation, options: { ...COMMON_OPTIONS, predicate: '__base64__', predicate_config: '__llms_config__', echo: false, dtdl: '' } },
    ];
    await page.goto(`/#${compress({ version: 1, input: ['a.'], recipe })}%21`);
    return requests;
}

test('@LLMs/Config lists the models of its server', async ({ page }) => {
    await open(page, 'Nop', 'https://llm.test/v1', '/chat/completions', '');
    await page.route('https://llm.test/v1/models', route => route.fulfill({ headers: CORS, json: { data: [{ id: 'one' }, { id: 'two' }] } }));
    await page.getByTestId('@LLMs/Config-model').click({ timeout: 20000 });
    await page.getByRole('option', { name: 'two' }).click();
    await expect(page.getByTestId('@LLMs/Config-model')).toHaveValue('two');
    await expect(page.getByText('__llms_config__(model,"two")').first()).toBeVisible();
});

test.describe('The API key of the configured server', () => {
    test('is sent by @DTDL/Generate to that server only', async ({ page }) => {
        const dtdl = { '@context': 'dtmi:dtdl:context;4', '@id': 'dtmi:ex:A;1', '@type': 'Interface', interfaces: [] };
        const requests = await open(page, '@DTDL/Generate', 'https://api.openai.com/v1', '/chat/completions', JSON.stringify(dtdl));
        await page.getByPlaceholder('Example: Create a temperature').fill('a sensor', { timeout: 20000 });
        // before the recipe is processed the operation has no configuration (and sends nothing)
        await expect(async () => {
            await page.getByRole('button', { name: 'Generate DTDL' }).click({ timeout: 500 });
            await expect.poll(() => requests.length, { timeout: 1500 }).toBeGreaterThan(1);
        }).toPass({ timeout: 20000 });
        expect(new Set(requests)).toEqual(new Set(['Bearer gsk_KEY https://api.openai.com/v1/chat/completions']));
        await expect(page.locator('pre.code-preview').filter({ hasText: 'dtmi:ex:A;1' }).first()).toBeAttached();
    });

    for (const [server, endpoint, url] of [
        ['https://api.openai.com/v1', '/chat/completions', 'https://api.openai.com/v1/chat/completions'],
        ['http://localhost:11434', '@evil.example/x', 'http://localhost:11434/@evil.example/x/chat/completions'],
    ]) {
        test(`is sent by @DTDL/Query to that server only (endpoint ${endpoint})`, async ({ page }) => {
            const requests = await open(page, '@DTDL/Query', server, endpoint, 'r(1). #show r/1.');
            await expect(async () => {
                await page.getByPlaceholder('Ask a question about your DTDL').fill('a question', { timeout: 500 });
                await page.getByRole('button', { name: 'Execute Query' }).click({ timeout: 500 });
                await expect.poll(() => requests.length, { timeout: 1500 }).toBeGreaterThan(0);
            }).toPass({ timeout: 20000 });
            await expect(page.getByText('Answer:')).toBeVisible({ timeout: 15000 });
            expect(new Set(requests)).toEqual(new Set([`Bearer gsk_KEY ${url}`]));
        });
    }
});

test.describe('@DTDL/Query', () => {
    const SERVER = 'https://api.groq.com/openai/v1';

    async function execute(page) {
        await expect(async () => {
            await page.getByPlaceholder('Ask a question about your DTDL').fill('a question', { timeout: 500 });
            await page.getByRole('button', { name: 'Execute Query' }).click({ timeout: 500 });
            await expect(page.getByText('Generated ASP Code:')).toBeVisible({ timeout: 1500 });
        }).toPass({ timeout: 20000 });
    }

    test('can be used again after an answer, that can be downloaded', async ({ page }) => {
        await open(page, '@DTDL/Query', SERVER, '/chat/completions', '```clingo\nr(1). #show r/1.\n```');
        await execute(page);
        await expect(page.getByText('Query Results (1 facts)')).toBeVisible({ timeout: 15000 });
        await expect(page.getByRole('button', { name: 'Execute Query' })).toBeEnabled();
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'YAML' }).click()]);
        expect(load(readFileSync(await download.path(), 'utf8'))).toMatchObject({ query: 'a question', results: ['r(1)'] });
    });

    test('can be used again after an error, that is shown', async ({ page }) => {
        await open(page, '@DTDL/Query', SERVER, '/chat/completions', 'not a program');
        await execute(page);
        await expect(page.getByText('ASP execution error')).toBeVisible({ timeout: 15000 });
        await expect(page.getByText('No results found')).toBeHidden();
        await expect(page.getByRole('button', { name: 'Execute Query' })).toBeEnabled();
    });
});
