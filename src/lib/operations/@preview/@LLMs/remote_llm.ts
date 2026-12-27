// The chat API of a remote server (OpenAI-compatible, or the one of Ollama): the request, its stream, its errors. No UI.
import {LLMs} from "$lib/operations/@LLMs/llms";

export interface RemoteOptions {
    server_type: string;
    server: string;
    endpoint: string;
    model: string;
    temperature: number;
    max_tokens: number;
    /** Let the model reason before it answers, as much as it wants. */
    thinking?: boolean;
}

/** Text or reasoning of the answer; `reason`: why it ended ("stop", "length"...). */
export interface Piece {
    text?: string;
    thought?: string;
    reason?: string;
    /** The server said that there is nothing more. */
    ended?: boolean;
}

export class RemoteError extends Error {
    constructor(message: string, readonly too_long = false) {
        super(message);
    }
}

export function url_of({server, endpoint}: Pick<RemoteOptions, 'server' | 'endpoint'>): string {
    return `${server.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;     // always on the server: the key goes there
}

export function host_of(server: string): string {
    try {
        return new URL(server).host;
    } catch {
        return server;
    }
}

/** Ollama on this computer has no API key. Elsewhere it is asked: a recipe of others can name any server. */
export function needs_key({server_type, server}: Pick<RemoteOptions, 'server_type' | 'server'>): boolean {
    let hostname = '';
    try {
        hostname = new URL(server).hostname;
    } catch { /* not a URL */ }
    return !(server_type === 'Ollama' && ['localhost', '127.0.0.1', '[::1]'].includes(hostname));
}

/** What a server can refuse: some models want `max_completion_tokens`, or only their own temperature. */
export interface Quirks {
    completion_tokens?: boolean;
    no_temperature?: boolean;
    no_switch?: boolean;
}

// what a server refused, for the next questions
const known_quirks = new Map<string, Quirks>();

/** How to ask for little or no reasoning: each server has its way. A model can spend the whole answer on it. */
function thinking_switch(server_type: string, model: string): object {
    if (server_type === 'OpenRouter') {
        return {reasoning: {effort: 'low'}};
    }
    if (/gpt-oss/.test(model)) {
        return {reasoning_effort: 'low'};
    }
    return server_type === 'Groq' ? {} : {chat_template_kwargs: {enable_thinking: false}};     // vLLM
}

export function request_body({server_type, endpoint, model, temperature, max_tokens, thinking}: RemoteOptions, messages: object[], quirks: Quirks = {}) {
    // 0.7 was the default until 2.0, meant as in other apps: here it was 0.7%, and the slider cannot give it
    const value = LLMs.scale_temperature(server_type, temperature === 0.7 ? 20 : temperature);
    if (/(^|\/)api\/chat\/*$/.test(endpoint)) {     // of Ollama, which also has an endpoint as the others
        return {
            model,
            messages,
            stream: true,
            options: {temperature: value, num_predict: max_tokens},
            ...(thinking || quirks.no_switch ? {} : {think: false}),
        };
    }
    return {
        model,
        messages,
        stream: true,
        ...(quirks.completion_tokens ? {max_completion_tokens: max_tokens} : {max_tokens}),
        ...(quirks.no_temperature ? {} : {temperature: value}),
        ...(thinking || quirks.no_switch ? {} : thinking_switch(server_type, model)),
    };
}

function message_of(json: any): string | undefined {
    const error = json?.error ?? json?.detail ?? json?.message;
    return typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : error ? JSON.stringify(error) : undefined;
}

/** The error of an answer that is not OK: also a page in HTML of a proxy. */
export async function error_of(response: Response): Promise<RemoteError> {
    const text = await response.text().catch(() => '');
    let message: string | undefined;
    try {
        message = message_of(JSON.parse(text));
    } catch { /* not JSON */ }
    const status = `${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
    const hint = response.status === 401 || response.status === 403 ? ' Check the API key: @LLMs/Register API Key replaces it.' : '';
    return new RemoteError(`${message ? `The server answered: ${message.slice(0, 500)}` : `The server failed (${status}).`}${hint}`,
        response.status === 413 || /context.?(length|window)|too (long|large|many tokens)|maximum.*tokens|max_model_len|input tokens/i.test(message ?? ''));
}

function pieces_of(json: any): Piece {
    const choice = json.choices?.[0];
    const message = choice?.delta ?? choice?.message ?? json.message ?? {};
    return {
        text: message.content || undefined,
        thought: message.reasoning_content || message.reasoning || message.thinking || undefined,
        ...(json.done === true || choice?.message ? {ended: true} : {}),
        reason: choice?.finish_reason ?? json.done_reason ?? undefined,
    };
}

/** The pieces of an answer: server-sent events, a JSON for each line (Ollama), or a single JSON (servers that do not stream). */
export async function* read_answer(response: Response): AsyncGenerator<Piece> {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let unread = '';    // not understood: a JSON on many lines, or not an answer
    let found = false;

    function* read(line: string): Generator<Piece> {
        line = line.trim();
        if (line === '' || line.startsWith(':') || /^(event|id|retry):/.test(line)) {
            return;     // e.g., ": OPENROUTER PROCESSING", while the model waits
        }
        const data = line.replace(/^data:\s*/, '');
        if (data === '[DONE]') {
            yield {ended: true};
            return;
        }
        let json;
        try {
            json = JSON.parse(data);
        } catch {
            unread += `${line}\n`;
            return;
        }
        if (json?.error) {
            throw new RemoteError(`The server stopped: ${message_of(json)}`);
        }
        if (typeof json === 'object' && json !== null) {
            found = true;
            yield pieces_of(json);
        }
    }

    try {
        for (;;) {
            const {done, value} = await reader.read();
            buffer += done ? decoder.decode() : decoder.decode(value, {stream: true});
            const lines = buffer.split('\n');
            buffer = done ? '' : lines.pop();
            for (const line of lines) {
                yield* read(line);
            }
            if (done) {
                break;
            }
        }
        if (!found) {
            let json;
            try {
                json = JSON.parse(unread);
            } catch {
                throw new RemoteError('The server did not answer as a chat API: check its URL and the endpoint in the settings.');
            }
            if (json.error) {
                throw new RemoteError(`The server answered: ${message_of(json)}`);
            }
            yield pieces_of(json);
        }
    } finally {
        reader.cancel().catch(() => { /* already closed */ });
    }
}

/** Send the messages; tried again, if the server refuses a parameter, in the way it wants. */
export async function send(options: RemoteOptions, api_key: string | undefined, messages: object[], signal: AbortSignal): Promise<Response> {
    const target = `${url_of(options)} ${options.model}`;
    const quirks: Quirks = {...known_quirks.get(target)};
    for (;;) {
        let response: Response;
        try {
            response = await fetch(url_of(options), {
                method: 'POST',
                headers: {'Content-Type': 'application/json', ...(api_key ? {Authorization: `Bearer ${api_key}`} : {})},
                body: JSON.stringify(request_body(options, messages, quirks)),
                signal,
            });
        } catch (error) {
            if (signal.aborted) {
                throw error;
            }
            throw new RemoteError(`${host_of(options.server)} cannot be reached: it is off, its URL is wrong, or it does not accept requests from this page.`
                + (options.server_type === 'Ollama' ? ` Start Ollama with OLLAMA_ORIGINS='${globalThis.location?.origin ?? '*'}'.` : ''));
        }
        if (response.ok) {
            known_quirks.set(target, quirks);
            return response;
        }
        const error = await error_of(response);
        const refused = (response.status === 400 || response.status === 422)
            && /unsupported|not (support|permitted|allowed)|instead|unrecognized|unknown|unexpected|extra|mandatory/i.test(error.message);
        if (refused && !quirks.completion_tokens && /max_tokens/.test(error.message) && /max_completion_tokens/.test(error.message)) {
            quirks.completion_tokens = true;
        } else if (refused && !quirks.no_temperature && /temperature/.test(error.message)) {
            quirks.no_temperature = true;
        } else if (refused && !options.thinking && !quirks.no_switch && /chat_template_kwargs|reasoning|think/i.test(error.message)) {
            quirks.no_switch = true;
        } else {
            throw error;
        }
    }
}
