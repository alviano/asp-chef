/*
 * API keys and passwords left in a recipe. A short link is a file in a public repository: anyone reads it, also after it is
 * removed, as it stays in the history. GitHub cannot find the keys there, because recipes are compressed. No Svelte, no DOM.
 */
import { Base64 } from 'js-base64';
import { decode_recipe_json } from './recipe_format';

export interface FoundSecret {
    /** E.g., "a Groq API key". Never the key itself. */
    what: string;
    /** E.g., "#2. Encode" or "the input". */
    where: string;
}

const FORMATS: [RegExp, string][] = [
    [/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/, 'a GitHub token'],
    [/\bgsk_[A-Za-z0-9]{30,}/, 'a Groq API key'],
    [/\bsk-ant-[A-Za-z0-9_-]{20,}/, 'an Anthropic API key'],
    [/\bsk-or-[A-Za-z0-9_-]{20,}/, 'an OpenRouter API key'],
    // letters and digits, as "sk-" can also start the name of something
    [/\bsk-(?!ant-|or-)(?=[A-Za-z_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{32,}/, 'an OpenAI API key'],
    [/\bAIza[0-9A-Za-z_-]{35}/, 'a Google API key'],
    [/\bhf_[A-Za-z0-9]{30,}/, 'a Hugging Face token'],
    [/\bnpm_[A-Za-z0-9]{36}/, 'an npm token'],
    [/\bA[KS]IA[0-9A-Z]{16}\b/, 'an AWS access key'],
    [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
    [/\bBearer\s+(?=[A-Za-z._~+/-]*[0-9])[A-Za-z0-9._~+/-]{20,}/, 'an authorization token'],
];
const SHORTEST_SAVED = 8;   // e.g., "ollama" is what some servers want as a key: it says nothing
const DEPTH = 4;            // of encoded text in encoded text

/** What a text has, also in its Base64 parts and in the recipes of its links. */
function secrets_in(text: string, saved: string[], depth = 0): string[] {
    const res = FORMATS.filter(([format]) => format.test(text)).map(([, what]) => what);
    if (saved.some(secret => text.includes(secret))) {
        res.push('a key saved in this browser');
    }
    if (depth < DEPTH) {
        for (const [, encoded] of text.matchAll(/#([A-Za-z0-9+/=]{20,})(?:!|%21)/g)) {
            try {
                res.push(...secrets_in(strings_of(decode_recipe_json(`${encoded}!`)), saved, depth + 1));
            } catch { /* not a recipe */ }
        }
        for (const [encoded] of text.matchAll(/[A-Za-z0-9+/]{16,}={0,2}/g)) {
            try {
                res.push(...secrets_in(Base64.decode(encoded), saved, depth + 1));
            } catch { /* not Base64 */ }
        }
    }
    return [...new Set(res)];
}

/** All the strings, as they are: in JSON the quotes and the new lines would be escaped. */
function strings_of(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    return typeof value === 'object' && value !== null ? Object.values(value).map(strings_of).join('\n') : '';
}

/** The keys in the recipe of a link; `saved` are the keys that the user saved in the browser. */
export function find_secrets(link: string, saved: string[] = []): FoundSecret[] {
    let json;
    try {
        json = decode_recipe_json(link.slice(link.indexOf('#') + 1).replace(/%21$/, '!'));
    } catch {
        return [];      // e.g., it is already a short link
    }
    const { recipe, ...rest } = json;
    const parts: [string, unknown][] = [
        ['the input', rest],
        ...recipe.map(({ operation, options }, index): [string, unknown] => [`#${index + 1}. ${operation}`, options]),
    ];
    return secrets_of(parts, saved);
}

/** The keys in some values, each with the name of its place. */
export function secrets_of(parts: [string, unknown][], saved: string[] = []): FoundSecret[] {
    const long_enough = saved.filter(secret => typeof secret === 'string' && secret.length >= SHORTEST_SAVED);
    return parts.flatMap(([where, value]) => secrets_in(strings_of(value), long_enough).map(what => ({ what, where })));
}

/** What to say before a link is public, or undefined if nothing was found. */
export function secrets_warning(link: string, saved: string[] = []): string | undefined {
    const found = find_secrets(link, saved);
    if (found.length === 0) {
        return undefined;
    }
    const list = found.slice(0, 5).map(({ what, where }) => `${what} in ${where}`).join(', ') + (found.length > 5 ? '...' : '');
    return `There seems to be ${list}. Everyone can read a short link, and what is saved stays in the history of the repository also ` +
        'if you remove it later. Press Cancel to take it out of the recipe first, or OK to save the link as it is.';
}
