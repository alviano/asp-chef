// The page and the connection of `asp-chef mcp` (its tools: src/lib/node/mcp.test.ts)
import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';
import { Bridge } from '../src/lib/node/mcp_bridge';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };

async function connect(page, bridge: Bridge, { context_ingredients = 0, encode_input = false } = {}) {
    await bridge.listen();
    const recipe = [
        { id: 'A', operation: 'Nop', options: COMMON_OPTIONS },
        { id: 'B', operation: 'Nop', options: COMMON_OPTIONS },
        { id: 'MCP', operation: '@LLMs/MCP AI Assistant', options: { ...COMMON_OPTIONS, server_url: `http://localhost:${bridge.port}`, auto_reconnect: true, context_ingredients } },
    ];
    await page.goto(`/#${compress({ version: 1, input: encode_input ? 'a.' : ['a.'], encode_input, recipe })}%21`);
    await page.getByRole('button', { name: 'Connect', exact: true }).click({ timeout: 20000 });
    await expect.poll(() => bridge.state).toBeDefined();
}

test.describe('asp-chef mcp', () => {
    let bridge: Bridge;
    test.beforeEach(() => { bridge = new Bridge({ port: 0 }); });
    test.afterEach(() => bridge.close());

    test('executes commands, and tells what it refused and the errors of the recipe', async ({ page }) => {
        await connect(page, bridge);
        await expect.poll(() => Object.keys(bridge.docs).length).toBeGreaterThan(100);
        const add = (options: object) => bridge.send({ action: 'add_operation', operation: 'Search Models', options });
        const [refused, wrong] = await Promise.all([add({ rule: 'b.' }), add({ rules: 'b :- .a' })]);
        expect(refused.refused).toMatch(/no option "rule"/);
        expect(wrong.refused).toBeUndefined();
        expect(wrong.state.errors!.join()).toMatch(/Ingredient at index 2 \(Search Models\).*Line 1/s);
        const right = await bridge.send({ action: 'edit_operation', at_index: 2, options: { rules: 'b :- a.' } });
        expect(right.state).toMatchObject({ errors: [], running: false, context_start: 0, encode_input: false, connector_index: 3 });
        await expect(page.getByTestId('Operation')).toHaveCount(4);
    });

    test('says what to check if the server is not reached', async ({ page }) => {
        await bridge.listen();
        const { port } = bridge;
        bridge.close();
        await page.goto(`/#${compress({ version: 1, input: [], recipe: [
            { id: 'MCP', operation: '@LLMs/MCP AI Assistant', options: { ...COMMON_OPTIONS, server_url: `http://localhost:${port}`, auto_reconnect: false, context_ingredients: 0 } },
        ] })}%21`);
        await page.getByRole('button', { name: 'Connect', exact: true }).click({ timeout: 20000 });
        await expect(page.getByText(/Is the server running\? .*access the apps on this device/).first()).toBeVisible();
    });

    test('says when the input is encoded, and what is out of the context', async ({ page }) => {
        await connect(page, bridge, { context_ingredients: 1, encode_input: true });
        const { state } = await bridge.send({ action: 'get_recipe' });
        expect(state).toMatchObject({ context_start: 1, encode_input: true, connector_index: 1 });
    });

    test('waits for a recipe that needs more than 3 seconds', async ({ page }) => {
        await connect(page, bridge);
        // the timeout of clingo is 5 seconds
        const { state } = await bridge.send({ action: 'add_operation', operation: 'Search Models',
            options: { rules: '1 {p(X,Y) : Y = 1..12} 1 :- X = 1..13. :- p(X,Y), p(Z,Y), X < Z.' } });
        expect(state.running).toBe(false);
        expect(state.errors!.join()).toMatch(/time/i);
    });

    test('leaves its place to another page, without taking it back', async ({ page, browser }) => {
        await connect(page, bridge);
        const other = await (await browser.newContext()).newPage();
        await other.goto(page.url());
        await other.getByRole('button', { name: 'Connect', exact: true }).click({ timeout: 20000 });
        await page.getByText('Activity log').click();
        await expect(page.getByText('another page connected to the server')).toBeVisible();
        await page.waitForTimeout(3500);        // it would connect again after 3 seconds
        await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();
        await other.context().close();
    });
});
