import { Base64 } from 'js-base64';
import { describe, expect, it } from 'vitest';
import { compress } from './recipe_format';
import { find_secrets, secrets_warning } from './secrets';

// made here, so that this file has nothing that looks like a key
const chars = (length: number) => 'aB3dE6gH9k'.repeat(10).slice(0, length);
const GROQ = `gsk_${chars(52)}`, GITHUB = `ghp_${chars(36)}`;
const link = (input: string, ...options: object[]) => `https://asp-chef.alviano.net/#${compress({
    version: 1, input: [input], recipe: options.map((option, i) => ({ id: String(i), operation: 'Encode', options: option })) })}%21`;

describe('keys in the recipe of a link', () => {
    it('says what they are and where', () => {
        expect(find_secrets(link(`a.\n${GROQ}`))).toEqual([{ what: 'a Groq API key', where: 'the input' }]);
        expect(find_secrets(link('a.', { content: 'b' }, { content: `token: "${GITHUB}"` }))).toEqual([{ what: 'a GitHub token', where: '#2. Encode' }]);
        expect(find_secrets(link('a.', { headers: { Authorization: `Bearer ${chars(30)}` } }))).toEqual([{ what: 'an authorization token', where: '#1. Encode' }]);
    });

    it.each([
        [`sk-ant-api03-${chars(40)}`, 'an Anthropic API key'], [`sk-or-v1-${chars(40)}`, 'an OpenRouter API key'], [`sk-proj-${chars(40)}`, 'an OpenAI API key'],
        [`AIza${chars(35)}`, 'a Google API key'], [`hf_${chars(34)}`, 'a Hugging Face token'], [`-----BEGIN ${'RSA'} PRIVATE KEY-----`, 'a private key'],
    ])('knows the format of %s', (key, what) => {
        expect(find_secrets(link(key)).map(found => found.what)).toEqual([what]);
    });

    it('looks in encoded text and in nested recipes', () => {
        expect(find_secrets(link(`__base64__("${Base64.encode(`key = ${GROQ}`)}").`))).toHaveLength(1);
        expect(find_secrets(link('a.', { url: link('b.', { content: GROQ }) }))).toEqual([{ what: 'a Groq API key', where: '#1. Encode' }]);
    });

    it('finds the keys saved in the browser, of any format', () => {
        expect(find_secrets(link('a.', { content: 'my-own-secret-1' }), ['my-own-secret-1', ''])).toEqual([{ what: 'a key saved in this browser', where: '#1. Encode' }]);
        expect(find_secrets(link('ollama.'), ['ollama'])).toEqual([]);     // too short to say something
    });

    it('does not see them where they are not', () => {
        for (const text of ['node(1..3). edge(X,Y) :- node(X), node(Y).', 'sk-learn-is-a-library-for-machine-learning', 'gsk_short', 'Bearer of the ring',
            'YOUR_API_KEY', '#const n = 3.', `__base64__("${Base64.encode('{"type": "bar", "data": [1, 2, 3], "label": "Groq"}')}").`]) {
            expect(find_secrets(link(text)), text).toEqual([]);
        }
        expect(find_secrets('https://asp-chef.alviano.net/s/examples')).toEqual([]);
    });

    it('warns without showing the key', () => {
        expect(secrets_warning(link('a.'))).toBeUndefined();
        const warning = secrets_warning(link(GROQ));
        expect(warning).toContain('There seems to be a Groq API key in the input.');
        expect(warning).not.toContain('gsk_');
    });
});
