import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

// a recipe with the assistant between other ingredients, and a server that sends `command` and records what it receives
async function open(page, { command = null, server = 'http://localhost:8100', context_ingredients = 0 } = {}) {
    const requests: string[] = [];
    const recipes: string[][] = [];
    await page.route(`${server}/**`, route => {
        const path = new URL(route.request().url()).pathname;
        requests.push(path);
        if (path === '/sync' && route.request().method() === 'POST') {
            recipes.push(route.request().postDataJSON().recipe.map(({ id }) => id));
        }
        return path === '/events'
            ? route.fulfill({
                headers: { ...CORS, 'content-type': 'text/event-stream' },
                body: command ? `event: command\ndata: ${JSON.stringify(command)}\n\n` : ': connected\n\n',
            })
            : route.fulfill({ json: {}, headers: CORS });
    });
    const nop = (id: string) => ({ id, operation: 'Nop', options: COMMON_OPTIONS });
    const recipe = [nop('A'), nop('B'), nop('C'),
        { id: 'MCP', operation: '@LLMs/MCP AI Assistant', options: { ...COMMON_OPTIONS, server_url: server, auto_reconnect: false, context_ingredients } },
        nop('AFTER')];
    await page.goto(`/#${compress({ version: 1, input: ['a.'], recipe })}%21`);
    await page.getByRole('button', { name: 'Connect', exact: true }).click({ timeout: 20000 });
    return { requests, recipes };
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
