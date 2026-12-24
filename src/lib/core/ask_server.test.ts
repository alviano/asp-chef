import { describe, expect, it } from 'vitest';
import { ask_server } from '$lib/core/ask_server';
import * as server from '$lib/operations/Server.logic';
import { models, options_of, strings, test_context } from '$lib/core/testing';

const replying = (body: string, status = 200) => ({ fetch: async () => new Response(body, { status }) });

describe('servers', () => {
    it('gives the reply', async () => {
        expect(await ask_server(replying('{"models": [["a"]]}'), 'http://x', {})).toEqual({ models: [['a']] });
    });

    it('reports the error of the server, a reply that is not JSON, and a server that is not reachable', async () => {
        await expect(ask_server(replying('{"error": "syntax error"}'), 'http://x', {})).rejects.toThrow(/^syntax error$/);
        await expect(ask_server(replying('<h1>Not found</h1>', 404), 'http://x', {})).rejects.toThrow(/did not reply with JSON \(status 404\)/);
        const off = { fetch: async () => { throw new TypeError('Failed to fetch'); } };
        await expect(ask_server(off, 'http://x', {})).rejects.toThrow(/Cannot reach the server http:\/\/x \(Failed to fetch\)\. Is it running\?/);
    });

    it('are used by the Server operation, which reports their errors', async () => {
        const options = options_of(server.default_extra_options, { url: 'http://x', options: '--models=0' });
        const bodies: unknown[] = [];
        const context = test_context({
            fetch: async (_url, init) => { bodies.push(JSON.parse(init.body as string)); return new Response('{"models": [["b"], []]}'); },
        });
        const program = `__base64__("${btoa('b.')}")`;
        expect(strings(await server.apply(models(['a', program]), options, context))).toEqual([['b'], []]);
        expect(bodies).toEqual([{ input_part: ['a'], decoded_input: ['b.'], options: '--models=0' }]);

        for (const [reply, message] of [['{"error": "syntax error"}', /syntax error/], ['{"result": 1}', /has no models/]] as const) {
            const failing = test_context(replying(reply));
            const output = await server.apply(models(['a']), options, failing);
            expect(output[0][0].str).toMatch(message);
            expect(failing.errors).toHaveLength(1);
        }
    });
});
