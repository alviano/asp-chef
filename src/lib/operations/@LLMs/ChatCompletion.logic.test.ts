import { describe, expect, it } from 'vitest';
import { Base64 } from 'js-base64';
import { models, options_of, strings, test_context } from '$lib/core/testing';
import * as config from './Config.logic';
import * as chat from './ChatCompletion.logic';

const b64 = (text: string) => Base64.encode(text);

/** Runs @LLMs/Config and @LLMs/Chat Completion with a server giving `answer`; the requests it received. */
async function run(atoms: string[][], answer: () => Response, { server = {}, options = {}, api_key = async () => 'KEY' } = {}) {
    const requests: { url: string, headers: Headers, body: any }[] = [];
    const context = test_context({
        api_key,
        expand_mustache_queries: async (_part, message) => message.replace('{{NAME}}', 'Alice'),
        fetch: async (url, init) => {
            requests.push({ url, headers: new Headers(init.headers), body: JSON.parse(init.body as string) });
            return answer();
        },
    });
    const input = await config.apply(models(...atoms), options_of(config.default_extra_options,
        { server: 'https://llm.example/v1', server_type: 'OpenAI', model: 'the-model', temperature: 50, ...server }), context);
    const output = await chat.apply(input, options_of(chat.default_extra_options, options), context);
    return { requests, context, output: strings(output).map(part => part.filter(atom => !atom.startsWith('__llms_config__'))) };
}
const completion = (content: string) => () => Response.json({ choices: [{ message: { content } }] });

describe('Chat Completion', () => {
    it('sends the messages, and adds the answer to the model', async () => {
        const { requests, output, context } = await run(
            [['a', `__system__("${b64('Be brief')}")`, `__user__("${b64('Hi {{NAME}} "è"')}")`, '__message__(assistant("ok"))']], completion('Ciao è'));
        expect(output).toEqual([['a', `__base64__("${b64('Ciao è')}")`]]);
        expect(context.errors).toEqual([]);
        expect(requests).toHaveLength(1);
        expect(requests[0].url).toBe('https://llm.example/v1/chat/completions');
        expect(requests[0].headers.get('authorization')).toBe('Bearer KEY');
        expect(requests[0].body).toEqual({
            model: 'the-model', stream: false, temperature: 0.5, messages: [
                { role: 'system', content: 'Be brief' }, { role: 'user', content: 'Hi Alice "è"' }, { role: 'assistant', content: 'ok' },
            ],
        });
    });

    it('asks once for each model, and echoes messages if requested', async () => {
        const user = `__user__("${b64('Hi')}")`;
        const { requests, output } = await run([['a', user], ['b', user]], completion('x'), { options: { echo_user: true, output: 'out' } });
        expect(requests).toHaveLength(2);
        expect(output).toEqual([['a', user, `out("${b64('x')}")`], ['b', user, `out("${b64('x')}")`]]);
    });

    it('reads the answers of Ollama', async () => {
        const { requests, output } = await run([[`__user__("${b64('Hi')}")`]], () => Response.json({ message: { content: 'x' } }),
            { server: { server_type: 'Ollama', endpoint: 'api/chat' } });
        expect(requests[0].url).toBe('https://llm.example/v1/api/chat');
        expect(requests[0].body.options).toEqual({ temperature: 0.5 });
        expect(output).toEqual([[`__base64__("${b64('x')}")`]]);
    });

    it('asks nothing without a configuration, or if the API key is refused', async () => {
        const context = test_context();     // no network, no API keys
        const input = models(['a', `__user__("${b64('Hi')}")`]);
        expect(strings(await chat.apply(input, options_of(chat.default_extra_options), context))).toEqual([['a']]);
        expect(context.errors).toEqual([]);

        const refused = await run([[`__user__("${b64('Hi')}")`]], completion('x'),
            { api_key: async () => { throw 'Access to API key forbidden!'; } });
        expect(refused.requests).toEqual([]);
        expect(refused.context.errors).toEqual(['Access to API key forbidden!']);
    });

    it.each([
        ['an error with a message', () => Response.json({ error: { message: 'bad model' } }, { status: 400 }), 'bad model'],
        ['an error as a string (Ollama)', () => Response.json({ error: 'model not found' }, { status: 404 }), 'model not found'],
        ['another JSON', () => Response.json({ detail: 'Unauthorized' }, { status: 401 }), 'status 401): {"detail":"Unauthorized"}'],
        ['no choices', () => Response.json({ choices: [] }), 'unexpected answer'],
        ['a page', () => new Response('<html>', { status: 502 }), 'did not answer with JSON (status 502)'],
    ])('reports %s', async (_name, answer, message) => {
        const { context } = await run([[`__user__("${b64('Hi')}")`]], answer);
        expect(context.errors).toHaveLength(1);
        expect(String(context.errors[0])).toContain(message);
    });
});
