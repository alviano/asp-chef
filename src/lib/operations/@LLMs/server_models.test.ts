import {afterEach, describe, expect, it, vi} from 'vitest';
import {is_listed, is_open, list_models, models_url, names_of} from './server_models';

afterEach(() => { vi.unstubAllGlobals(); });

describe('the models of a server', () => {
    it.each([
        ['https://api.groq.com/openai/v1', '/chat/completions', 'https://api.groq.com/openai/v1/models'],
        ['https://llm.test/v1/', 'chat/completions', 'https://llm.test/v1/models'],
        ['https://llm.test', 'v1/chat/completions', 'https://llm.test/v1/models'],
        ['https://llm.test/v1', '', 'https://llm.test/v1/models'],
        ['https://llm.test/v1', 'other', 'https://llm.test/v1/models'],
        ['http://localhost:11434', 'api/chat', 'http://localhost:11434/api/tags'],
        ['http://localhost:11434/api', 'chat', 'http://localhost:11434/api/tags'],
        ['http://localhost:11434/v1', 'chat/completions', 'http://localhost:11434/v1/models'],
    ])('of %s with the endpoint %s are at %s', (server, endpoint, url) => {
        expect(models_url({server, endpoint})).toBe(url);
    });

    it.each(['@evil.test/chat/completions', '//evil.test/api/chat', '.evil.test'])('are asked to that server only, also with the endpoint %s', endpoint => {
        expect(new URL(models_url({server: 'https://llm.test', endpoint})).host).toBe('llm.test');
    });

    it('have names, in the format of OpenAI and of Ollama', () => {
        expect(names_of({data: [{id: 'b'}, {id: 'a'}, {id: 'b'}, {}]})).toEqual(['a', 'b']);
        expect(names_of({models: [{name: 'qwen:4b'}]})).toEqual(['qwen:4b']);
        expect(() => names_of({})).toThrow('no list');
    });

    it('are recognized, also if their name can be written in another way', () => {
        const models = ['qwen:latest', 'llama:8b', 'models/gemini', 'openai/gpt', 'free/one:free'];
        expect(['qwen', 'qwen:latest', 'llama:8b', 'gemini', 'OpenAI/gpt', 'openai/gpt:online', 'free/one:free'].filter(name => !is_listed(name, models))).toEqual([]);
        expect(['openrouter/free', 'llama', 'llama:70b', 'free/one', ''].filter(name => is_listed(name, models))).toEqual([]);
    });

    it('are given without a key only by some servers', () => {
        expect(is_open({server: 'https://openrouter.ai/api/v1'})).toBe(true);
        expect(is_open({server: 'http://localhost:11434'})).toBe(true);
        expect(is_open({server: 'https://openrouter.ai.evil.test'})).toBe(false);
    });

    it('are asked once, and again after an error', async () => {
        const fetch = vi.fn().mockResolvedValueOnce(new Response('{"error":{"message":"Busy"}}', {status: 503}))
            .mockResolvedValue(new Response('{"data":[{"id":"m"}]}'));
        vi.stubGlobal('fetch', fetch);
        const server = {server: 'https://once.test/v1', endpoint: 'chat/completions'};
        await expect(list_models(server, 'K')).rejects.toThrow('Busy');
        expect(await list_models(server, 'K')).toEqual(['m']);
        expect(await list_models(server, 'K')).toEqual(['m']);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(fetch.mock.calls[1][1].headers).toEqual({Authorization: 'Bearer K'});
    });
});
