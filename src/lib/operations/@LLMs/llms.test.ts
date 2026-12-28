import { describe, expect, it } from 'vitest';
import { LLMs } from './llms';

describe('The base URL of chat clients', () => {
    it.each([
        ['https://api.openai.com/v1', '/chat/completions', 'https://api.openai.com/v1'],   // the default endpoint: clients add it
        ['https://api.openai.com/v1/', 'chat/completions/', 'https://api.openai.com/v1'],
        ['https://api.openai.com/v1', undefined, 'https://api.openai.com/v1'],
        ['https://llm.example', '/v1/chat/completions', 'https://llm.example/v1'],
        ['https://llm.example', 'v2', 'https://llm.example/v2'],
    ])('of %s and %s is %s', (server, endpoint, url) => {
        expect(LLMs.chat_base_url(server, endpoint)).toBe(url);
    });

    it.each(['@evil.example/x', '.evil.example', '//evil.example', ':1@evil.example', '\\evil.example'])('is on the server also with the endpoint %s', (endpoint) => {
        expect(new URL(LLMs.chat_base_url('http://llm.example', endpoint)).host).toBe('llm.example');
    });
});

it.each([
    ['https://api.groq.com/openai/v1', 'OpenAI', 'Groq'],
    ['https://openrouter.ai/api/v1', 'Groq', 'OpenRouter'],
    ['https://api.openai.com/v1', 'Groq', 'OpenAI'],
    ['http://localhost:11434', 'Groq', 'Ollama'],
    ['https://llm.example/v1', 'Groq', 'OpenAI'],
    ['https://groq.com.example/v1', 'OpenRouter', 'OpenAI'],
    ['https://llm.example', 'Ollama', 'Ollama'],
    ['https:/', 'Groq', 'Groq'],
])('The type of %s, given as %s, is %s', (server, type, right) => {
    expect(LLMs.type_of_server(server, type)).toBe(right);
});
