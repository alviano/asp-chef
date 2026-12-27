// The models of a server, to choose one: OpenAI-compatible servers, and Ollama. No UI.
import {RemoteError, error_of, host_of, url_of} from "$lib/operations/@preview/@LLMs/remote_llm";

export interface ModelServer {
    server: string;
    endpoint: string;
}

const PATIENCE = 15_000;        // ms
const FRESH = 5 * 60_000;       // ms

const known = new Map<string, {models: Promise<string[]>, at: number}>();

/** The address of the list, from the one of the chat: always on the same server, as the key goes there. */
export function models_url({server, endpoint}: ModelServer): string {
    const chat = url_of({server, endpoint: endpoint || 'chat/completions'}).replace(/\/+$/, '');
    if (/\/api\/(chat|generate)$/.test(chat)) {
        return chat.replace(/\/\w+$/, '/tags');         // Ollama
    }
    return /\/chat\/completions$/.test(chat) ? chat.replace(/\/chat\/completions$/, '/models') : url_of({server, endpoint: 'models'});
}

/** Servers that give the list to anyone, or that are on this computer. */
export function is_open({server}: Pick<ModelServer, 'server'>): boolean {
    try {
        return ['openrouter.ai', 'localhost', '127.0.0.1', '[::1]'].includes(new URL(server).hostname);
    } catch {
        return false;
    }
}

export function names_of(json: any): string[] {
    const list = json?.data ?? json?.models ?? json;
    if (!Array.isArray(list)) {
        throw new RemoteError('The server has no list of models: write the name.');
    }
    const names = list.map(model => typeof model === 'string' ? model : model?.id ?? model?.name).filter(name => typeof name === 'string' && name !== '');
    return [...new Set<string>(names)].sort((first, second) => first.localeCompare(second));
}

/** Whether the server has the model: some names can be written in more ways, as `qwen` for `qwen:latest` (Ollama), or `name:online` (OpenRouter). */
export function is_listed(model: string, models: string[]): boolean {
    const plain = (name: string) => name.trim().toLowerCase().replace(/^models\//, '').replace(/:latest$/, '');
    const names = new Set(models.map(plain));
    return names.has(plain(model)) || (/^[^:]+\/[^:]+:[a-z]+$/i.test(model) && names.has(plain(model.split(':')[0])));
}

async function ask(url: string, api_key: string | undefined): Promise<string[]> {
    let response: Response;
    try {
        response = await fetch(url, {headers: api_key ? {Authorization: `Bearer ${api_key}`} : {}, signal: AbortSignal.timeout(PATIENCE)});
    } catch {
        throw new RemoteError(`The list of models of ${host_of(url)} cannot be read: write the name.`);
    }
    if (response.status === 404 || response.status === 405) {
        throw new RemoteError('The server has no list of models: write the name.');
    }
    if (!response.ok) {
        throw await error_of(response);
    }
    return names_of(await response.json().catch(() => undefined));
}

/** Asked again after some minutes, or after an error. */
export function list_models(server: ModelServer, api_key?: string): Promise<string[]> {
    const url = models_url(server);
    const key = `${url} ${api_key ?? ''}`;
    const last = known.get(key);
    if (last && Date.now() - last.at < FRESH) {
        return last.models;
    }
    const models = ask(url, api_key);
    known.set(key, {models, at: Date.now()});
    models.catch(() => known.delete(key));
    return models;
}
