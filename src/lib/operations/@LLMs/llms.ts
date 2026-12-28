/* eslint-disable no-restricted-globals -- API keys are stored in the browser (only the UI calls these functions) */
// no UI: the confirmation to use a stored API key is asked by the caller (e.g., with a dialog)

export class LLMs {
    /** Event of the window: a key was added or removed in this tab. */
    public static readonly API_KEYS_CHANGED = 'asp-chef-api-keys';

    public static STORAGE_API_KEYS_KEY() {
        return '@LLMs/API keys';
    }

    public static SERVER_TYPES() {
        return ['Groq', 'Ollama', 'OpenAI', 'OpenRouter'];
    }

    /**
     * The type that the server has by its address, or the given one if it can be right: Groq and OpenRouter are only at their
     * own addresses, and the other servers are compatible with OpenAI (e.g., vLLM), or Ollama if the user says so.
     */
    public static type_of_server(server: string, type: string): string {
        let url: URL;
        try {
            url = new URL(server);
        } catch {
            return type;        // not written yet
        }
        const is = (domain: string) => url.hostname === domain || url.hostname.endsWith(`.${domain}`);
        return is('groq.com') ? 'Groq' : is('openrouter.ai') ? 'OpenRouter' : is('openai.com') ? 'OpenAI' : url.port === '11434' ? 'Ollama'
            : type === 'Ollama' ? 'Ollama' : 'OpenAI';
    }

    public static DEFAULT_SERVER() {
        return 'https://api.groq.com/openai/v1';
    }

    public static api_keys_in_local_storage() {
        return JSON.parse(localStorage.getItem(LLMs.STORAGE_API_KEYS_KEY()) || '{}');
    }

    public static api_keys_in_session_storage() {
        return JSON.parse(sessionStorage.getItem(LLMs.STORAGE_API_KEYS_KEY()) || '{}');
    }

    public static add_api_key_in_local_storage(server, api_key) {
        const keys = LLMs.api_keys_in_local_storage();
        keys[server] = api_key;
        localStorage.setItem(LLMs.STORAGE_API_KEYS_KEY(), JSON.stringify(keys));
        window.dispatchEvent(new Event(LLMs.API_KEYS_CHANGED));
    }

    public static add_api_key_in_session_storage(server, api_key) {
        const keys = LLMs.api_keys_in_session_storage();
        keys[server] = api_key;
        sessionStorage.setItem(LLMs.STORAGE_API_KEYS_KEY(), JSON.stringify(keys));
        window.dispatchEvent(new Event(LLMs.API_KEYS_CHANGED));
    }

    public static remove_api_key_from_local_storage(server) {
        const keys = LLMs.api_keys_in_local_storage();
        keys[server] = undefined;
        localStorage.setItem(LLMs.STORAGE_API_KEYS_KEY(), JSON.stringify(keys));
        window.dispatchEvent(new Event(LLMs.API_KEYS_CHANGED));
    }

    public static remove_api_key_from_session_storage(server) {
        const keys = LLMs.api_keys_in_session_storage();
        keys[server] = undefined;
        sessionStorage.setItem(LLMs.STORAGE_API_KEYS_KEY(), JSON.stringify(keys));
        window.dispatchEvent(new Event(LLMs.API_KEYS_CHANGED));
    }

    /** Whether a key for the server is saved in the browser. */
    public static has_api_key(server: string): boolean {
        return Boolean(LLMs.api_keys_in_session_storage()[server] ?? LLMs.api_keys_in_local_storage()[server]);
    }

    public static access_api_key(server, confirm: (message: string) => Promise<boolean>): Promise<string> {
        return new Promise((resolve, reject) => {
            const enabled_api_keys = this.api_keys_in_session_storage();
            if (Object.keys(enabled_api_keys).includes(server)) {
                resolve(enabled_api_keys[server]);
            } else {
                const api_keys = this.api_keys_in_local_storage();
                if (Object.keys(api_keys).includes(server)) {
                    confirm(`Enable API key for ${server} (in this session)?`).then(confirmed => {
                        if (confirmed) {
                            this.add_api_key_in_session_storage(server, api_keys[server]);
                            resolve(api_keys[server]);
                        } else {
                            reject('Access to API key forbidden!');
                        }
                    });
                } else {
                    reject(`No API key found for this server: ${server}.\n\nPlease add it using @LLMs/Register API Key.`);
                }
            }
        });
    }

    /**
     * The base URL for the chat clients of LangChain, which add /chat/completions themselves. The endpoint is given by
     * the recipe: it is always a path of the server, because the API key of the server is sent there.
     */
    public static chat_base_url(server: string, endpoint = ''): string {
        const path = endpoint.replace(/^\/+|\/+$/g, '').replace(/(^|\/)chat\/completions$/, '');
        return server.replace(/\/+$/, '') + (path ? `/${path}` : '');
    }

    public static encode_string(str) {
        return `${str}`.replaceAll('"', '\\"');
    }

    public static decode_string(str) {
        return `${str}`.replaceAll('\\"', '"');
    }

    // the temperature of @LLMs/Config (0-100) in the range of the server type (OpenRouter if not given)
    public static scale_temperature(server_type, temperature) {
        const max = {
            Groq: 2.0,
            Ollama: 1.0,
            OpenAI: 1.0,
            OpenRouter: 2.0,
        };
        return ((max[server_type] ?? max.OpenRouter) * Math.max(0, Math.min(100, Number(temperature) || 0))) / 100;
    }

    public static add_temperature(server_type, temperature, props) {
        const value = LLMs.scale_temperature(server_type, temperature);
        if (server_type === 'Groq' || server_type === 'OpenAI' || server_type === 'OpenRouter') {
            props.temperature = value;
        } else /* if (server_type === "Ollama") */ {
            if (!('options' in props)) {
                props.options = {};
            }
            props.options.temperature = value;
        }
    }
}
