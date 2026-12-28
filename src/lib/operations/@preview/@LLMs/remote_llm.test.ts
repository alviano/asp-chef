import {afterEach, describe, expect, it, vi} from 'vitest';
import {error_of, needs_key, read_answer, request_body, send, url_of, type Piece, has_tools} from './remote_llm';
import {TOOLS} from './tools';

const options = {server_type: 'OpenAI', server: 'https://llm.test/v1', endpoint: 'chat/completions', model: 'm', temperature: 50, max_tokens: 10, thinking: true};
const read = async (...chunks: string[]) => {
    const encoder = new TextEncoder();
    const body = new ReadableStream({start(controller) { chunks.forEach(chunk => controller.enqueue(encoder.encode(chunk))); controller.close(); }});
    const pieces: Piece[] = [];
    for await (const piece of read_answer(new Response(body))) pieces.push(piece);
    return {text: pieces.map(({text}) => text ?? '').join(''), thought: pieces.map(({thought}) => thought ?? '').join(''), reason: pieces.findLast(({reason}) => reason)?.reason, ended: pieces.some(({ended}) => ended)};
};
const say = (content: string, more = {}) => `data: ${JSON.stringify({choices: [{delta: {content}, ...more}]})}\n\n`;

describe('the answer of a server', () => {
    it('is read from events, also with comments, without spaces and split anywhere', async () => {
        const stream = `: OPENROUTER PROCESSING\n\nevent: x\n${say('Hel')}${say('lo è', {finish_reason: 'stop'}).replace('data: ', 'data:')}data: [DONE]\n\n`;
        const bytes = [...new TextEncoder().encode(stream)];
        expect(await read(stream)).toEqual({text: 'Hello è', thought: '', reason: 'stop', ended: true});
        const split = new ReadableStream({start(c) { bytes.forEach(byte => c.enqueue(new Uint8Array([byte]))); c.close(); }});
        let text = '';
        for await (const piece of read_answer(new Response(split))) text += piece.text ?? '';
        expect(text).toBe('Hello è');
    });

    it('can have the reasoning', async () => {
        expect(await read('data: {"choices":[{"delta":{"reasoning_content":"hm"}}]}\n', 'data: {"choices":[{"delta":{"reasoning":"m"}}]}\n', say('Yes'))).toMatchObject({text: 'Yes', thought: 'hmm'});
    });

    it('is read from Ollama, also without a last new line', async () => {
        expect(await read('{"message":{"content":"a"}}\n', '{"message":{"content":"b"},"done":true,"done_reason":"length"}')).toEqual({text: 'ab', thought: '', reason: 'length', ended: true});
    });

    it('that stops without a word on its end is not taken for complete', async () => {
        expect(await read(say('Half'))).toEqual({text: 'Half', thought: '', reason: undefined, ended: false});
    });

    it('is read from servers that do not stream', async () => {
        expect(await read(JSON.stringify({choices: [{message: {content: 'all'}, finish_reason: 'stop'}]}, null, 2))).toEqual({text: 'all', thought: '', reason: 'stop', ended: true});
    });

    it('with an error in the middle, or that is not an answer, fails', async () => {
        await expect(read(say('Half'), 'data: {"error":{"message":"Provider disconnected"}}\n')).rejects.toThrow('Provider disconnected');
        await expect(read('<html>Hello</html>')).rejects.toThrow('did not answer as a chat API');
        await expect(read('')).rejects.toThrow('did not answer as a chat API');
    });
});

describe('errors', () => {
    it('are explained', async () => {
        expect((await error_of(new Response('<html>', {status: 502, statusText: 'Bad Gateway'}))).message).toBe('The server failed (502 Bad Gateway).');
        expect((await error_of(new Response('{"error":{"message":"Rate limit"}}', {status: 429}))).message).toBe('The server answered: Rate limit');
        expect((await error_of(new Response('{"error":"no model"}', {status: 404}))).message).toContain('no model');
        expect((await error_of(new Response('{}', {status: 401}))).message).toContain('Register API Key');
        expect((await error_of(new Response('{"error":{"message":"This model\'s maximum context length is 8192 tokens"}}', {status: 400}))).too_long).toBe(true);
        expect((await error_of(new Response('{"error":{"message":"Rate limit"}}', {status: 429}))).too_long).toBe(false);
    });
});

describe('requests', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('have the parameters of the server', () => {
        expect(request_body(options, [])).toEqual({model: 'm', messages: [], stream: true, max_tokens: 10, temperature: 0.5, tools: TOOLS});
        expect(request_body({...options, server_type: 'Ollama', endpoint: '/api/chat'}, [])).toEqual({model: 'm', messages: [], stream: true, options: {temperature: 0.5, num_predict: 10}});
        expect(request_body({...options, server_type: 'Ollama', endpoint: '/v1/chat/completions'}, [])).toMatchObject({max_tokens: 10, temperature: 0.5});
        expect(request_body({...options, temperature: 0.7}, [])).toMatchObject({temperature: 0.2});
    });

    it('go to the server of the key, whatever the endpoint is', () => {
        for (const endpoint of ['@evil.example/x', '//evil.example', '.evil.example']) {
            expect(new URL(url_of({server: 'https://llm.test', endpoint})).host).toBe('llm.test');
        }
        expect(url_of({server: 'https://llm.test/v1/', endpoint: '/chat'})).toBe('https://llm.test/v1/chat');
    });

    it('need no key only for Ollama on this computer', () => {
        expect(needs_key({server_type: 'Ollama', server: 'http://localhost:11434'})).toBe(false);
        expect(needs_key({server_type: 'Ollama', server: 'http://127.0.0.1:11434'})).toBe(false);
        expect(needs_key({server_type: 'Ollama', server: 'https://localhost.evil.example'})).toBe(true);
        expect(needs_key({server_type: 'OpenAI', server: 'http://localhost:1234'})).toBe(true);
        expect(needs_key({server_type: 'Ollama', server: ''})).toBe(true);
    });

    it('are sent again without what the server refuses', async () => {
        const sent: any[] = [];
        vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
            const body = JSON.parse(init.body as string);
            sent.push(body);
            const error = body.max_tokens ? "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead."
                : body.temperature !== undefined ? "Unsupported value: 'temperature' does not support 0.5 with this model." : '';
            return error ? new Response(JSON.stringify({error: {message: error}}), {status: 400}) : new Response('ok');
        });
        await send(options, 'KEY', [], new AbortController().signal);
        expect(sent.length).toBe(3);
        expect(sent[2]).toEqual({model: 'm', messages: [], stream: true, max_completion_tokens: 10, tools: TOOLS});
    });

    it('have no tools after a server refuses them', async () => {
        const with_other = {...options, model: 'without tools'};
        vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => JSON.parse(init.body as string).tools
            ? new Response(JSON.stringify({error: {message: '"auto" tool choice requires --enable-auto-tool-choice'}}), {status: 400}) : new Response('ok'));
        expect(has_tools(with_other)).toBe(true);
        await expect(send(with_other, 'KEY', [], new AbortController().signal)).rejects.toMatchObject({no_tools: true});
        expect(has_tools(with_other)).toBe(false);
        expect((await send(with_other, 'KEY', [], new AbortController().signal)).ok).toBe(true);
        expect(has_tools({...options, endpoint: 'api/chat'})).toBe(false);
    });

    it('ask for little reasoning in the way of the server, until it refuses', async () => {
        const quick = {...options, thinking: false};
        expect(request_body(quick, [])).toMatchObject({chat_template_kwargs: {enable_thinking: false}});
        expect(request_body({...quick, server: 'https://openrouter.ai/api/v1'}, [])).toMatchObject({reasoning: {effort: 'low'}});
        expect(request_body({...quick, server_type: 'Groq', model: 'openai/gpt-oss-120b'}, [])).toMatchObject({reasoning_effort: 'low'});
        expect(request_body({...quick, server_type: 'Ollama', endpoint: 'api/chat'}, [])).toMatchObject({think: false});
        // the type is Groq in a new assistant: another server is not Groq
        expect(request_body({...quick, server_type: 'Groq'}, [])).toMatchObject({chat_template_kwargs: {enable_thinking: false}});
        const groq = {...quick, server_type: 'Groq', server: 'https://api.groq.com/openai/v1'};
        expect(request_body({...groq, model: 'qwen/qwen3.6-27b'}, [])).toMatchObject({reasoning_effort: 'none'});
        expect(request_body(groq, [])).not.toHaveProperty('chat_template_kwargs');
        const sent: any[] = [];
        vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
            sent.push(JSON.parse(init.body as string));
            return sent.at(-1).chat_template_kwargs ? new Response('{"error":{"message":"Unrecognized request argument supplied: chat_template_kwargs"}}', {status: 400}) : new Response('ok');
        });
        const {signal} = new AbortController();
        await send({...quick, model: 'other'}, 'KEY', [], signal);
        await send({...quick, model: 'other'}, 'KEY', [], signal);
        expect(sent.map(body => 'chat_template_kwargs' in body)).toEqual([true, false, false]);      // the refusal is remembered
    });

    it('that do not reach the server say it', async () => {
        vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
        await expect(send(options, 'KEY', [], new AbortController().signal)).rejects.toThrow('llm.test cannot be reached');
    });
});
