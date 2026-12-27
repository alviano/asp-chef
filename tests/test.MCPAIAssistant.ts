import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

// a recipe with the assistant between other ingredients, and a server that sends `command` and records what it receives
async function open(page, { command = null, server = 'http://localhost:8100', context_ingredients = 0, input = 'a.', live = false }: { command?: object | object[], server?: string, context_ingredients?: number, input?: string, live?: boolean } = {}) {
    const requests: string[] = [];
    const recipes: string[][] = [];
    const commands = command === null ? [] : [command].flat();
    if (!live) await page.route(`${server}/**`, route => {
        const path = new URL(route.request().url()).pathname;
        requests.push(path);
        if (path === '/sync' && route.request().method() === 'POST') {
            recipes.push(route.request().postDataJSON().recipe.map(({ id }) => id));
        }
        return path === '/events'
            ? route.fulfill({
                headers: { ...CORS, 'content-type': 'text/event-stream' },
                body: commands.map(data => `event: command\ndata: ${JSON.stringify(data)}\n\n`).join('') || ': connected\n\n',
            })
            : route.fulfill({ json: {}, headers: CORS });
    });
    const nop = (id: string) => ({ id, operation: 'Nop', options: COMMON_OPTIONS });
    const recipe = [nop('A'), nop('B'), nop('C'),
        { id: 'MCP', operation: '@LLMs/MCP AI Assistant', options: { ...COMMON_OPTIONS, server_url: server, auto_reconnect: false, context_ingredients } },
        nop('AFTER')];
    await page.goto(`/#${compress({ version: 1, input: [input], recipe })}%21`);
    await page.getByRole('button', { name: 'Connect', exact: true }).click({ timeout: 20000 });
    return { requests, recipes };
}

// a server that keeps the connection open, as the real one: `result` sends a command and gives the errors in its answer
async function live_server() {
    const syncs: { errors: string[] }[] = [];
    let events;
    const server = createServer((request, response) => {
        if (request.url === '/events') {
            response.writeHead(200, { ...CORS, 'content-type': 'text/event-stream' }).write(': connected\n\n');
            events = response;
            return;
        }
        let body = '';
        request.on('data', data => { body += data; }).on('end', () => {
            if (request.url === '/sync' && request.method === 'POST') syncs.push(JSON.parse(body));
            response.writeHead(200, CORS).end('{}');
        });
    });
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    return {
        url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        syncs,
        async result(command: object) {
            await expect.poll(() => syncs.length).toBeGreaterThan(0);
            await new Promise(done => setTimeout(done, 600));       // the first messages are over
            const before = syncs.length;
            events.write(`event: command\ndata: ${JSON.stringify(command)}\n\n`);
            await expect.poll(() => syncs.length, { timeout: 10000 }).toBeGreaterThan(before);
            return syncs[before].errors.join('\n');     // the first one after the command is taken for its result
        },
        close: () => { server.closeAllConnections(); server.close(); },
    };
}

const ingredients = (page) => page.getByTestId('Operation');
const log = (page) => page.getByText('Activity log').click();

test.describe('@LLMs/MCP AI Assistant', () => {
    test('removes the ingredients up to the end of the context, not itself and those after it', async ({ page }) => {
        await open(page, { command: { action: 'remove_operations', at_index: 1, how_many: 0 } });
        await log(page);
        await expect(page.getByText('remove_operations at 1 (count: 2)')).toBeVisible();
        await expect(ingredients(page)).toHaveCount(3);     // A, the assistant, AFTER
        await expect(page.getByText(/MCP Server:/)).toBeVisible();
    });

    for (const [command, message] of [
        [{ action: 'swap_operations', index_1: -1, index_2: 0 }, 'swap_operations ignored'],
        [{ action: 'swap_operations', index_1: 0 }, 'swap_operations ignored'],
        [{ action: 'add_operation', operation: 'Nop', at_index: -1 }, 'add_operation failed'],
        [{ action: 'remove_operations', at_index: 0, how_many: -1 }, 'remove_operations failed'],
        [{ action: 'edit_operation', op_id: 'A', at_index: 0, options: { show: false } }, 'edit_operation ignored'],
    ] as const) {
        test(`refuses ${JSON.stringify(command)}`, async ({ page }) => {
            const errors: string[] = [];
            page.on('pageerror', error => errors.push(error.message));
            await open(page, { command, context_ingredients: 2 });      // the context is B and C
            await log(page);
            await expect(page.getByText(message)).toBeVisible();
            await expect(ingredients(page)).toHaveCount(5);
            expect(errors).toEqual([]);
        });
    }

    test('never touches what is before the context, also after removals', async ({ page }) => {
        const remove = { action: 'remove_operations', at_index: 0, how_many: 1 };
        await open(page, { command: [remove, remove, { action: 'remove_all_operations' }], context_ingredients: 1 });     // the context is C
        await log(page);
        await expect(page.getByText('remove_operations failed')).toBeVisible();
        await expect(page.getByText('remove_all_operations (in context)')).toBeVisible();
        await expect(ingredients(page)).toHaveCount(4);     // A, B, the assistant, AFTER
    });

    test('executes the commands in order, each one after the effects of the other', async ({ page }) => {
        await open(page, { command: ['Union', 'Unique', 'Merge'].map((operation, i) => ({ action: 'add_operation', operation, at_index: 3 + i })) });
        await log(page);
        for (const text of ['"Union" at 3', '"Unique" at 4', '"Merge" at 5']) {
            await expect(page.getByText(`add_operation ${text}`)).toBeVisible();
        }
        await expect(ingredients(page)).toHaveCount(8);
    });

    for (const [name, command, message] of [
        ['an operation that does not exist', { action: 'add_operation', operation: 'Search Modelz' }, /no operation "Search Modelz"; similar ones: .*Search Models/],
        ['an option that does not exist', { action: 'add_operation', operation: 'Filter', options: { regex: 'a' } }, /Filter has no option "regex".*pattern/],
        ['an option of another type', { action: 'edit_operation', op_id: 'A', at_index: 0, options: { apply: 'no' } }, /"apply" of Nop must be a boolean/],
    ] as const) {
        test(`tells the server that it refused ${name}`, async ({ page }) => {
            const server = await live_server();
            await open(page, { server: server.url, live: true });
            expect(await server.result(command)).toMatch(message);
            await expect(ingredients(page)).toHaveCount(5);
            expect(await server.result({ action: 'toggle_show_operation', at_index: 0 })).toBe('');
            server.close();
        });
    }

    test('tells the server the error of the recipe after a command', async ({ page }) => {
        const server = await live_server();
        await open(page, { server: server.url, live: true });
        expect(await server.result({ action: 'add_operation', operation: 'Search Models', options: { rules: 'b :- .c' } })).toMatch(/Ingredient at index 3 \(Search Models\): .*Line 1, column 8/s);
        server.close();
    });

    test('asks before a key in the input goes to the server', async ({ page }) => {
        const { requests } = await open(page, { input: `k("gsk_${'a1B2'.repeat(10)}").` });
        await expect(page.getByText('a Groq API key in the input')).toBeVisible();
        expect(requests).not.toContain('/sync');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByText('MCP Server: Disconnected')).toBeVisible();
        expect(requests).not.toContain('/sync');
    });

    test('asks before connecting to a server that is not on this computer', async ({ page }) => {
        const { requests } = await open(page, { server: 'https://mcp.example' });
        const dialog = page.getByRole('dialog').filter({ hasText: 'https://mcp.example' });
        await expect(dialog).toBeVisible();
        expect(requests).toEqual([]);

        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByText('MCP Server: Disconnected')).toBeVisible();
        expect(requests).toEqual([]);

        await page.getByRole('button', { name: 'Connect', exact: true }).click();
        await dialog.getByRole('button', { name: 'OK' }).click();
        await expect.poll(() => requests).toContain('/events');
    });
});
