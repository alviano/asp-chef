// @vitest-environment node
import { afterEach, expect, test } from 'vitest';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync, readFileSync } from 'node:fs';
import { create_mcp_server, documentation_file } from './mcp';
import { Bridge, is_allowed_origin, type PageState } from './mcp_bridge';
import { default_wasm_path, load_operations, node_clingo_run, run_recipe_in_node } from './runner';

const ORIGIN = 'https://asp-chef.alviano.net';
const closing: (() => unknown)[] = [];
afterEach(async () => { for (const close of closing.splice(0).reverse()) await close(); });

async function a_bridge(options = {}) {
    const bridge = new Bridge({ port: 0, wait_ms: 300, ...options });
    await bridge.listen();
    closing.push(() => bridge.close());
    return bridge;
}

const post = (bridge: Bridge, path: string, body: unknown, headers = {}) => fetch(`http://127.0.0.1:${bridge.port}/${path}`, {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...headers },
});

const STATE: PageState = {
    recipe: [{ id: 'A', operation: 'Nop', options: {} }, { id: 'M', operation: '@LLMs/MCP AI Assistant', options: {} }],
    input: 'a.', encode_input: false, context_start: 0, connector_index: 1, errors: [], results: [],
};

/** A page: `answer` gives what it posts after a command (undefined: nothing). */
async function a_page(bridge: Bridge, answer: (command: any) => object | undefined, state: object = STATE) {
    const events: string[] = [];
    const stop = new AbortController();
    closing.push(() => stop.abort());
    const response = await fetch(`http://127.0.0.1:${bridge.port}/events`, { headers: { Origin: ORIGIN }, signal: stop.signal });
    (async () => {
        for await (const chunk of response.body!.pipeThrough(new TextDecoderStream()) as unknown as AsyncIterable<string>) {
            events.push(chunk);
            const data = /^event: command\ndata: (.*)/.exec(chunk);
            const answered = data && answer(JSON.parse(data[1]));
            if (answered) await post(bridge, 'sync', { ...state, ...answered });
        }
    })().catch(() => undefined);
    return { events, stop };
}

const done = (command: any) => ({ results: [{ request_id: command.request_id }] });

test('only the pages of ASP Chef and of this computer can connect', async () => {
    for (const origin of [ORIGIN, 'http://localhost:5188', 'http://127.0.0.1:80', 'http://[::1]:3000']) expect(is_allowed_origin(origin)).toBe(true);
    for (const origin of [undefined, 'null', 'https://evil.test', 'https://asp-chef.alviano.net.evil.test', 'http://asp-chef.alviano.net',
        'http://localhost.evil.test', 'file://localhost']) expect(is_allowed_origin(origin)).toBe(false);
    expect(is_allowed_origin('https://example.org', ['https://example.org'])).toBe(true);

    const bridge = await a_bridge();
    await a_page(bridge, () => undefined);
    expect((await post(bridge, 'sync', STATE, { Origin: 'https://evil.test' })).status).toBe(403);
    expect(bridge.state).toBeUndefined();
    expect((await post(bridge, 'sync', STATE, { 'Content-Type': 'text/plain' })).status).toBe(400);
    expect((await post(bridge, 'sync', { recipe: 1 })).status).toBe(400);
    expect((await post(bridge, 'sync', STATE)).status).toBe(200);
    expect(bridge.state?.input).toBe('a.');
});

test('the result of a command is the one with its identifier', async () => {
    const bridge = await a_bridge();
    await a_page(bridge, command => {
        post(bridge, 'sync', { ...STATE, input: 'typing', results: [] }).catch(() => undefined);     // the user is typing: not a result
        return command.n === 1 ? { input: 'one', ...done(command) } : { results: [{ request_id: command.request_id, refused: 'no' }] };
    });
    const [one, two] = await Promise.all([bridge.send({ action: 'x', n: 1 }), bridge.send({ action: 'x', n: 2 })]);
    expect(one).toMatchObject({ state: { input: 'one' }, refused: undefined });
    expect(two.refused).toBe('no');
});

test('version 1 of the app does not say what it executed: its first message is the result', async () => {
    const bridge = await a_bridge();
    await a_page(bridge, () => ({ results: undefined, errors: ['bad'] }));
    expect((await bridge.send({ action: 'x' })).state.errors).toEqual(['bad']);
});

test('a page that disconnects, or is replaced, ends the command', async () => {
    const bridge = await a_bridge();
    await expect(bridge.send({ action: 'x' })).rejects.toThrow('No page of ASP Chef is connected');
    const first = await a_page(bridge, () => undefined);
    const waiting = expect(bridge.send({ action: 'x' })).rejects.toThrow('another page');
    await expect.poll(() => first.events.join('')).toContain('command');
    const second = await a_page(bridge, done);
    await waiting;
    expect(first.events.join('')).toContain('event: replaced');
    await bridge.send({ action: 'x' });     // the first page, closing, does not disconnect the second one
    second.stop.abort();
    await expect.poll(() => bridge.state).toBeUndefined();
});

test('a port that is taken is told, and tried again', async () => {
    const other = await a_bridge();
    const bridge = new Bridge({ port: other.port });
    closing.push(() => bridge.close());
    await expect(bridge.listen()).rejects.toThrow('is used by another program');
    other.close();
    await bridge.listen();
});

async function a_client(bridge: Bridge) {
    const [{ operations }, clingo_run] = await Promise.all([load_operations(), node_clingo_run(default_wasm_path())]);
    const server = create_mcp_server({
        version: '0', bridge, operations,
        documentation: async operation => {
            const file = `static/doc/${documentation_file(operation)}`;
            return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
        },
        run: data => run_recipe_in_node(data, { operations, clingo_run, no_network: true }),
    });
    const client = new Client({ name: 'test', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    closing.push(() => client.close());
    return async (name: string, args: Record<string, unknown> = {}) => {
        const { content, isError } = await client.callTool({ name, arguments: args });
        return (isError ? 'ERROR ' : '') + (content as { text: string }[])[0].text;
    };
}

test('operations can be searched and read without a page', async () => {
    const call = await a_client(await a_bridge());
    expect((await call('search_operations', { query: 'csv' })).split('\n')[0]).toMatch(/^Generate CSV: /);
    expect(await call('search_operations')).toMatch(/^Search Models$/m);
    expect(await call('get_operation_docs', { operation: 'Parse CSV' })).toMatch(/- separator \(default "TAB"\)/);
    expect(await call('get_operation_docs', { operation: 'Search Model' })).toMatch(/^ERROR .*Similar ones: .*Search Models/);
    expect(await call('get_recipe')).toMatch(/^ERROR No page of ASP Chef is connected/);
}, 30000);

test('recipes run without a page, and their mistakes are told', async () => {
    const call = await a_client(await a_bridge());
    const search = (options: object) => call('run_recipe', { input: 'a. § b.', recipe: [{ operation: 'Nop' }, { operation: 'Search Models', options }] });
    expect(await search({ rules: 'c :- a.' })).toBe('2 models:\na.\nc.\n§\nb.');
    expect(await search({ rules: 'c :- .a' })).toMatch(/^ERROR Errors:\nIngredient 1 \(Search Models\): Line 1/);
    expect(await search({ rule: 'c.' })).toMatch(/^ERROR Ingredient 1: Search Models has no option "rule"/);
    expect(await call('run_recipe', { recipe: [{ operation: 'Search' }] })).toMatch(/^ERROR There is no operation "Search"/);
    expect(await call('run_recipe', { input: 'x,1', encode: true, recipe: [{ operation: 'Parse CSV', options: { separator: ',' } }] }))
        .toBe('1 model:\n__cell__(1,1,"x").\n__cell__(1,2,1).');
}, 30000);

test('recipes that a model runs have no network', async () => {
    const call = await a_client(await a_bridge());
    expect(await call('run_recipe', { input: 'secret.', recipe: [{ operation: '@dumbo/Herbrand Base' }] })).toMatch(/^ERROR .*No network here/s);
}, 30000);

test('the recipe in the page is read, changed and run', async () => {
    const bridge = await a_bridge();
    const commands: any[] = [];
    const rules = `b :- a. % ${'x'.repeat(5000)}`;
    await a_page(bridge, command => {
        commands.push(command);
        return command.at_index === 7 ? { results: [{ request_id: command.request_id, refused: 'invalid at_index' }] } : done(command);
    }, { ...STATE, errors: ['Input: wrong'], recipe: [{ id: 'A', operation: 'Search Models', options: { apply: true, rules } }, STATE.recipe[1]] });
    const call = await a_client(bridge);
    const recipe = await call('get_recipe');
    expect(recipe).toMatch(/Input:\na\./);
    expect(recipe).toMatch(/more characters: get_recipe with index 0/);
    expect(recipe).toContain('- Input: wrong');
    expect(recipe).not.toContain('"apply"');        // it has its default value
    expect(await call('get_recipe', { index: 0 })).toContain(rules);
    expect(await call('add_operation', { operation: 'Nop', at_index: 0 })).toMatch(/^Done\.\n\nThe recipe has errors:.*0\. Search Models\n1\. @LLMs\/MCP AI Assistant \(this connection/s);
    expect(commands.at(-1)).toMatchObject({ action: 'add_operation', operation: 'Nop', at_index: 0, options: {} });
    expect(await call('edit_operation', { index: 7, options: {} })).toBe('ERROR Not done: invalid at_index');
    expect(await call('run_recipe')).toBe('1 model:\na.\nb.');
}, 30000);

test('a part of a recipe runs only with an input', async () => {
    const bridge = await a_bridge();
    await a_page(bridge, done, { ...STATE, context_start: 2 });
    const call = await a_client(bridge);
    expect(await call('run_recipe')).toMatch(/^ERROR 2 ingredients before/);
    expect(await call('run_recipe', { input: 'c.' })).toBe('1 model:\nc.');
}, 30000);
