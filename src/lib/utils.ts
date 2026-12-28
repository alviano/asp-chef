import type {PrologRunner, PrologTask} from "$lib/operations/@preview/prolog";
import type {PythonRunner} from "$lib/operations/@preview/python";
import type {CodeLanguage} from "$lib/recipe";
import { consts } from '$lib/consts';
import { Base64 } from 'js-base64';
import { BROWSER_CACHE_POLICY_VALUES, fetch_github_api, fetch_github_content, lua_lib, lua_lib_expression, lua_lib_string, parse_relaxed_json, public_url_github, public_url_github_from_jsDelivr, public_url_hack_md, split_with_limit } from '$lib/core/helpers';
import type { GitHubEnvironment } from '$lib/core/helpers';
import { expand_short_link } from '$lib/core/recipe_format';
import { ClingoCalls } from '$lib/core/clingo';
import { CodeError } from '$lib/core/code_error';
import { javascript_problem } from '$lib/core/code_operation';
import { TaskStopped, timeout_message } from '$lib/core/task_runner';
import type { ClingoFailure } from '$lib/core/clingo_errors';
import { RecentDownloads } from '$lib/core/recent';
import { secrets_warning } from '$lib/core/secrets';
import { expand_mustache_queries } from '$lib/core/mustache';
import { type Atom, type Model, is_valid_predicate, parse_atom, parse_atoms, predicates, rename_predicate } from '$lib/core/atoms';
// dumbo-svelte's helpers, from their modules: its `Utils` class would bundle all of them (Markdown included) at startup
import { show_alert, show_confirm, snackbar } from 'dumbo-svelte/dialogs';
import { abbreviate, add_copy_button, delay } from 'dumbo-svelte/misc';
import { uncompress } from 'dumbo-svelte/compress';
import { dom_purify, render_inline_markdown, render_markdown, render_markdown_async } from '$lib/markdown.svelte';
import AsyncLock from 'async-lock';
import ClingoWorker from '$lib/clingo.worker?worker';
import Clingo64Worker from '$lib/clingo64.worker?worker';
import { supports_64_bits } from '$lib/core/clingo6';
import { EXPAND_TEMPLATES, has_templates, only_on_templates, to_clingo_5 } from '$lib/core/templates';
import JavascriptWorker from '$lib/javascript.worker?worker';
import {settings, ui} from "$lib/state.svelte";
import { v4 as uuidv4 } from 'uuid';


const originalConsole = {
    uuid: 'a9162e31-3e85-4736-a548-98f38b7bb25e',
    log: console.log,
    warn: console.warn,
    error: console.error
};

export class Utils {
    /** A notification. An error is shown as text: as it is, the page would loop, trying to show it as a component. */
    static snackbar = (message: unknown, options?: Parameters<typeof snackbar>[1]) => snackbar(String(message), options);
    static confirm = show_confirm;
    static alert = show_alert;
    static delay = delay;
    static uncompress = uncompress;
    static abbreviate = abbreviate;

    private static _clingo_timeout = 5;
    private static _clingo_reject = null;
    // the operations on each model wait here all together: by default more than 1000 are an error
    private static _clingo_lock = new AsyncLock({ maxPending: Infinity });
    private static _clingo_options = new Map();
    private static _clingo_worker: Worker | null = null;
    private static _clingo_worker_64 = false;
    private static _clingo_ready: Promise<void> | null = null;
    private static _browser_cache_policy: RequestCache = 'default';
    private static _worker: Worker | null = null;
    private static _worker_reject: ((error: Error) => void) | null = null;

    private static _BROWSER_CACHE_POLICY_VALUES = BROWSER_CACHE_POLICY_VALUES;

    static get browser_cache_policy_values() {
        return { ...this._BROWSER_CACHE_POLICY_VALUES };
    }

    static get browser_cache_policy() {
        return this._browser_cache_policy;
    }

    static set browser_cache_policy(value: RequestCache) {
        if (!(value in this._BROWSER_CACHE_POLICY_VALUES)) {
            throw new Error('Invalid value for browser cache policy');
        }
        this._browser_cache_policy = value;
    }

    /** Markdown to sanitized HTML: '' while the Markdown module loads (templates are updated when it is ready). */
    static render_markdown(content: string) {
        return render_markdown(content);
    }

    /** Markdown to sanitized HTML, loading the Markdown module if needed (for code outside templates). */
    static render_markdown_async(content: string) {
        return render_markdown_async(content);
    }

    static render_inline_markdown(content: string) {
        return render_inline_markdown(content);
    }

    static dom_purify(content: string) {
        return dom_purify(content);
    }

    static add_copy_button(pre) {
        add_copy_button(pre);
        pre.addEventListener('scroll', (_) => {
            if (pre.scrollLeft === 0) {
                pre.classList.remove('scroll');
            } else {
                pre.classList.add('scroll');
            }
        });
    }

    /** Stop the JavaScript code that is running, if any, also to say its options. */
    static worker_terminate() {
        this._describing.forEach(stop => stop());
        this.stop_worker_run();
    }

    private static stop_worker_run() {
        this._worker?.terminate();
        this._worker = null;
        this._worker_reject?.(new Error('Terminated'));
        this._worker_reject = null;
    }

    /** What JavaScript code returns, in a web worker, in at most `timeout` seconds. */
    private static javascript_result(worker: Worker, task: { code: string, input: Model[], options: unknown }, timeout: number,
        message: string, on_start?: (reject: (error: Error) => void) => void): Promise<unknown> {
        let timeout_ref: ReturnType<typeof setTimeout>;
        return new Promise<unknown>((resolve, reject) => {
            on_start?.(reject);
            worker.onmessage = ({ data }) => data.err !== undefined ? reject(new CodeError(javascript_problem(data, task.code))) : resolve(data.res);
            worker.onerror = (event) => reject(new Error(event.message || 'the web worker failed'));
            worker.postMessage(task);
            timeout_ref = setTimeout(() => reject(new Error(message)), timeout * 1000);
        }).finally(() => {
            clearTimeout(timeout_ref);
            worker.terminate();
        });
    }

    /** What JavaScript code returns for the input (one at a time: code still running is stopped), in at most `timeout` seconds. */
    static async worker_run(code: string, input: Model[], options: unknown, timeout: number): Promise<unknown> {
        this.stop_worker_run();
        const worker = this._worker = new JavascriptWorker();
        try {
            return await this.javascript_result(worker, { code, input, options }, timeout, timeout_message(timeout),
                reject => { this._worker_reject = reject; });
        } finally {
            if (this._worker === worker) {
                this._worker = null;
                this._worker_reject = null;
            }
        }
    }

    /**
     * What JavaScript code says of itself, that may first import libraries from a CDN. In its own worker: the one of
     * `worker_run` is stopped by the recipe, and stops it.
     */
    static describe_javascript(code: string, timeout: number): Promise<any> {
        return this.javascript_result(new JavascriptWorker(), { code, input: [], options: 'DESCRIBE' }, timeout, `TIMEOUT ${timeout} seconds`);
    }

    private static readonly _describing = new Set<() => void>();

    /** As `describe_javascript`, for an ingredient: the recipe waits for it, and stops it (`worker_terminate`) if it is changed. */
    static async describe_ingredient(code: string): Promise<any> {
        let stop: () => void;
        try {
            return await this.javascript_result(new JavascriptWorker(), { code, input: [], options: 'DESCRIBE' }, this.clingo_timeout,
                timeout_message(this.clingo_timeout), reject => { this._describing.add(stop = () => reject(new TaskStopped())); });
        } finally {
            this._describing.delete(stop!);
        }
    }

    /** What the code of an operation to register says of itself: it must have a name. */
    static async describe_code(language: CodeLanguage, code: string, timeout = 30): Promise<{ name: string, doc: string, options: string[] }> {
        const res = await (language === 'Python' ? this.describe_python(code, timeout) : this.describe_javascript(code, timeout)).catch(error => {
            const line = error instanceof CodeError ? error.problem.line : undefined;
            throw line === undefined ? error : new Error(`${error.message} (line ${line} of the code)`, { cause: error });
        }) as any;
        if (!res?.name || typeof res.name !== 'string') {
            throw new Error(`The code does not give its name (see the documentation of @config/Register ${language})`);
        }
        return { ...res, doc: res.doc ?? '', options: res.options ?? [] };
    }

    private static _prolog?: PrologRunner;

    /** The answers of SWI Prolog, computed in a web worker (see prolog.ts), in at most `timeout` seconds. */
    static async run_prolog(task: PrologTask, timeout = this.clingo_timeout): Promise<string[][]> {
        const [{ default: PrologWorker }, { PrologRunner }] = await Promise.all([
            import('$lib/operations/@preview/prolog.worker?worker'), import('$lib/operations/@preview/prolog')]);
        this._prolog ??= new PrologRunner((on_message, on_error) => {
            const worker = new PrologWorker();
            worker.onmessage = ({ data }) => on_message(data);
            worker.onerror = event => on_error(new Error(event.message || 'the web worker failed'));
            return { send: task => worker.postMessage(task), stop: () => worker.terminate() };
        });
        return this._prolog.run(task, timeout);
    }

    static prolog_terminate() {
        this._prolog?.stop();
    }

    private static _python?: PythonRunner;

    private static async new_python(): Promise<PythonRunner> {
        const { python_worker, PythonRunner } = await import('$lib/operations/@preview/python');
        return new PythonRunner((on_message, on_error) => {
            // Pyodide needs a module: with ?worker, it is one only in the development server
            const worker = new Worker(new URL('./operations/@preview/python.worker.ts', import.meta.url), { type: 'module' });
            worker.onmessage = ({ data }) => on_message(data);
            worker.onerror = event => on_error(new Error(event.message || 'the web worker failed'));
            return python_worker(message => worker.postMessage(message), () => worker.terminate());
        });
    }

    /** What Python code returns, in a web worker (see python.ts), in at most `timeout` seconds. */
    static async run_python(code: string, input: Model[], options: unknown, timeout = this.clingo_timeout): Promise<unknown> {
        const python = await this.new_python();
        this._python ??= python;        // the worker starts with the first task
        return this._python.run({ code, input, options }, timeout);
    }

    /** What Python code says of itself, apart from the recipe: they do not stop each other, and share nothing. */
    private static async describe_python(code: string, timeout: number): Promise<unknown> {
        const python = await this.new_python();
        try {
            return await python.run({ code, input: [], options: 'DESCRIBE' }, timeout);
        } finally {
            python.stop();
        }
    }

    /** Stop the Python code that is running, if any; Python itself, slow to start, is kept if not `also_idle`. */
    static python_terminate(also_idle = false) {
        if (also_idle) {
            this._python?.stop();
        } else {
            this._python?.stop_tasks();
        }
    }

    static get clingo_timeout() {
        return this._clingo_timeout;
    }

    static set clingo_timeout(value: number) {
        this._clingo_timeout = value;
    }

    static reset_clingo_options() {
        this.clingo_timeout = 5;
        this._clingo_options.clear();
    }

    static reset_config() {
        this.reset_clingo_options();
        this._browser_cache_policy = 'default';
    }

    static change_clingo_option(key, value) {
        this._clingo_options.set(key, value);
    }

    static async clingo_terminate(message = 'Error: terminated.') {
        clearTimeout(this._clingo_timer);   // the run that is stopped never ends: its timeout would stop another run
        this._clingo_discard_worker();
        const reject = this._clingo_reject;
        this._clingo_reject = null;
        if (reject !== null && settings.clingo_remote_on) {
            try {
                await this.__remote_clingo_terminate();
            } catch {
                /* the server is not reachable: nothing to terminate */
            }
        }
        reject?.(message);
    }

    private static _clingo_discard_worker() {
        this._clingo_worker?.terminate();
        this._clingo_worker = null;
        this._clingo_ready = null;
    }

    /** The worker of clingo, with clingo loaded (by the first run, or by the first one after a termination). */
    private static async _clingo_loaded_worker(): Promise<Worker> {
        const use_64_bits = settings.clingo_64 && supports_64_bits();
        if (this._clingo_worker !== null && this._clingo_worker_64 !== use_64_bits) {
            this._clingo_discard_worker();      // the setting changed
        }
        if (this._clingo_worker === null) {
            const worker = use_64_bits ? new Clingo64Worker() : new ClingoWorker();
            this._clingo_worker_64 = use_64_bits;
            this._clingo_worker = worker;
            this._clingo_ready = new Promise<void>((resolve, reject) => {
                worker.onmessage = ({ data }) => data.type === 'ready' ? resolve() : reject(data.error);
                worker.onerror = (event) => reject(event.message || 'the web worker failed');
                worker.postMessage({ type: 'init' });
            });
        }
        const worker = this._clingo_worker;
        try {
            await this._clingo_ready;
        } catch (error) {
            if (this._clingo_worker === worker) {
                this._clingo_discard_worker();  // the next run tries again
            }
            throw new Error(`Cannot load clingo (${error}). Check your connection and reload the page.`, { cause: error });
        }
        return worker;
    }

    /** Start loading clingo, if it runs in the browser, without waiting for it: a failure is reported by the first run. */
    static preload_clingo() {
        if (!settings.clingo_remote_on) {
            this._clingo_loaded_worker().catch(() => { /* the first run tries again */ });
        }
    }

    static async __remote_clingo(endpoint, data = {}) {
        return fetch(`${settings.server_url}/clingo/${endpoint}/`, {
            method: 'POST',
            mode: 'cors',
            cache: Utils.browser_cache_policy,
            credentials: 'same-origin',
            headers: new Headers([['Content-Type', 'application/json']]),
            body: JSON.stringify({
                uuid: settings.clingo_remote_uuid,
                ...data
            })
        });
    }

    static async __remote_clingo_terminate() {
        await this.__remote_clingo('terminate');
    }

    static async __remote_clingo_run(program: string, number: number, options, timeout: number) {
        const response = await this.__remote_clingo('run', {
            program,
            number,
            options,
            timeout
        });
        return await response.json();
    }

    static async clingo_run(program: string, number = 1, options = [], timeout = null) {
        const the_timeout = timeout !== null ? timeout : this._clingo_timeout;
        return await this._clingo_lock.acquire('clingo', () => new Promise((resolve, reject) => {
            this._clingo_reject = reject;  // also while clingo is loading
            const the_options = [
                ...options,
                ...Array.from(this._clingo_options, ([key, value]) => `${key}${value}`)
            ];
            const run = settings.clingo_remote_on && !only_on_templates(options) ?
                this._clingo_run_on_server(program, number, the_options, the_timeout) :
                this._clingo_run_in_worker(program, number, the_options, the_timeout);
            run.then(resolve, reject);
        }).finally(() => {
            this._clingo_reject = null;
        }));
    }

    private static _clingo_timer: ReturnType<typeof setTimeout> | undefined;

    private static _start_clingo_timeout(seconds: number) {
        this._clingo_timer = setTimeout(() => this.clingo_terminate(
            `Error: TIMEOUT ${seconds} seconds (it can be increased with a Set Timeout ingredient)`
        ), seconds * 1000);
        return this._clingo_timer;
    }

    private static async _clingo_run_on_server(program: string, number: number, options: string[], timeout: number) {
        if (has_templates(program)) {       // they are expanded here: a server may have any clingo
            const expanded = await this._clingo_run_in_worker(program, 0, [EXPAND_TEMPLATES], timeout);
            if (expanded.Result === 'ERROR') {
                return expanded;
            }
            program = to_clingo_5(expanded.atoms.join('\n'));
        }
        const timeout_ref = this._start_clingo_timeout(timeout);
        try {
            const data = await this.__remote_clingo_run(program, number, options, timeout);
            delete data.Input;
            return data;
        } catch (error) {
            throw new Error(`The remote clingo server ${settings.server_url} failed (${error}). ` +
                'Is it running, and did you allow this site to access it? It needs clingo and bubblewrap (bwrap) installed. ' +
                'Remote clingo can be disabled in the options of ASP Chef.', { cause: error });
        } finally {
            clearTimeout(timeout_ref);
        }
    }

    private static async _clingo_run_in_worker(program: string, number: number, options: string[], timeout: number) {
        const worker = await this._clingo_loaded_worker();
        // the timeout starts when clingo is loaded, and again after what only this program needs (templates, clingo-dl)
        let timeout_ref = this._start_clingo_timeout(timeout);
        try {
            const result: any = await new Promise((resolve, reject) => {
                worker.onmessage = ({ data }) => {
                    if (data.type === 'loading') {
                        clearTimeout(timeout_ref);
                    } else if (data.type === 'loaded') {
                        clearTimeout(timeout_ref);
                        timeout_ref = this._start_clingo_timeout(timeout);
                    } else if (data.type === 'result') {
                        resolve(data.result);
                    } else {
                        reject(new Error(`clingo failed (${data.error})`));
                    }
                };
                worker.onerror = (event) => {
                    this._clingo_discard_worker();
                    reject(new Error(`clingo failed (${event.message || 'the web worker failed'})`));
                };
                worker.postMessage({ type: 'run', args: [program, number, options] });
            });
            if (result.Result === 'ERROR' && /bad_alloc|out of memory/i.test(result.Error)) {
                // clingo keeps the memory it has: a new one is loaded
                this._clingo_discard_worker();
                result.Error = 'clingo is out of memory' + (this._clingo_worker_64 || !supports_64_bits() ? '' :
                    ': more than 4 GB can be allowed in the options of ASP Chef (More memory for clingo)');
            }
            return result;
        } finally {
            clearTimeout(timeout_ref);
        }
    }

    // the calls to clingo live in $lib/core/clingo (no UI), on top of clingo_run
    private static _clingo_calls = new ClingoCalls((program, number, options) => Utils.clingo_run(program, number, options));

    static async search_model(program: string) {
        return this._clingo_calls.search_model(program);
    }

    static async search_models(program: string, number: number, raises: boolean, include_lua_chef_lib = false) {
        return this._clingo_calls.search_models(program, number, raises, include_lua_chef_lib);
    }

    static async search_optimal_models(program: string, number: number, raises: boolean, cost_predicate = '') {
        return this._clingo_calls.search_optimal_models(program, number, raises, cost_predicate);
    }

    static async cautious_consequences(program: string) {
        return this._clingo_calls.cautious_consequences(program);
    }

    static async brave_consequences(program: string) {
        return this._clingo_calls.brave_consequences(program);
    }

    static async expand_templates(program: string) {
        return this._clingo_calls.expand_templates(program);
    }

    static async describe_templates(program: string) {
        return this._clingo_calls.describe_templates(program);
    }

    static async reify_program(program: string) {
        return this._clingo_calls.reify_program(program);
    }

    // the atom functions live in $lib/core/atoms (no UI): these names are kept for existing code
    static predicates(models: Model[]) {
        return predicates(models);
    }

    static rename_predicate(atom: Atom, predicate: string) {
        return rename_predicate(atom, predicate);
    }

    static is_valid_predicate(pred: string) {
        return is_valid_predicate(pred);
    }

    static parse_atom(atom: string) {
        return parse_atom(atom);
    }

    static parse_atoms(atoms: string[]) {
        return parse_atoms(atoms);
    }

    static async parse_answer_set(atoms: string) {
        return this.parse_atoms(await this.search_model(atoms));
    }

    static flatten_output(output_value, empty_model = 'EMPTY MODEL') {
        return output_value
            .map((atoms) =>
                atoms.length === 0 ? empty_model : atoms.map((atom) => atom.str + '.').join('\n')
            )
            .join('\n' + consts.SYMBOLS.MODELS_SEPARATOR + '\n');
    }

    static keep_occurrences(input_string, regex) {
        const res = [];
        let last_index = 0;
        [...input_string.matchAll(regex)].map((match) => {
            const index = match.index || 0;
            res.push(consts.SYMBOLS.MODELS_SEPARATOR.repeat(index - last_index));
            res.push(match[0]);
            last_index = index + match[0].length;
        });
        res.push(consts.SYMBOLS.MODELS_SEPARATOR.repeat(input_string.length - last_index));
        return res.join('');
    }

    static public_url_hack_md(url) {
        return public_url_hack_md(url);
    }

    private static readonly recent_downloads = new RecentDownloads();

    /** The value of `load`, or the one of the last minutes for the same key (according to the cache policy). */
    static remember<T>(key: string, load: () => Promise<T>): Promise<T> {
        return this.recent_downloads.get(key, load, this.browser_cache_policy);
    }

    static forget_downloads() {
        this.recent_downloads.clear();
        this.refused_repositories.forEach(repository => this.github_permissions.delete(repository));   // ask again
        this.refused_repositories.clear();
    }

    private static readonly github_permissions = new Map<string, Promise<boolean>>();
    private static readonly refused_repositories = new Set<string>();

    /** The token for the API of GitHub, if the user allows recipes to read the repository of `url` (asked once). */
    static async ask_github_token(url: string, limit_reached = false): Promise<string | null> {
        const token = settings.github_api_token;
        const repository = new URL(url).pathname.match(/^\/repos\/([^/]+\/[^/]+)\/contents\//)?.[1].toLowerCase();
        const public_repository = `${consts.SHORT_LINKS_DEFAULT_USERNAME}/${consts.SHORT_LINKS_DEFAULT_REPOSITORY}`;   // no need to ask
        if (!token || !repository || repository === public_repository) {
            return null;
        }
        if (!this.github_permissions.has(repository)) {
            this.github_permissions.set(repository, this.ask((limit_reached
                ? `Too many requests to GitHub from your network: for up to one hour, it may refuse to give a file of ${repository} without your token. `
                : `GitHub refuses to give a file of ${repository} without your token: it may be private. `) +
                'Use your token to read this repository? The recipe can send its files elsewhere: ' +
                'accept only if you trust the recipe.'));
        }
        if (await this.github_permissions.get(repository)) {
            return token;
        }
        this.refused_repositories.add(repository);
        return null;
    }

    private static get github() {
        return {
            fetch: (url: string, init?: RequestInit) => fetch(url, {cache: Utils.browser_cache_policy, ...init}),
            ask_github_token: (url: string, limit_reached: boolean) => this.ask_github_token(url, limit_reached),
        };
    }

    static fetch_github_api(url: string) {
        return fetch_github_api(this.github, url);
    }

    static async fetch_github_content(url, predicate = null, url_is_public = false) {
        const content = await this.remember(`file ${url}`, () => fetch_github_content(this.github, url, null, url_is_public));
        return predicate ? parse_atom(`${predicate}("${content}")`) : content;
    }

    /**
     * The code at a (public) address, given by the user to register an operation. The token, if GitHub refuses without it:
     * 'ask' the user, 'use' it (the user allowed it for this address), or 'no'.
     * `refused`: it may be a private file. Failures are in `error`.
     */
    static fetch_registered_code(url: string, token: 'ask' | 'use' | 'no') {
        return this.fetch_registered(token, async env => Base64.decode(await fetch_github_content(env, url, null, true)));
    }

    /** The same for a recipe: what its short link leads to, without the domain (`url` itself, if it is not a short link). */
    static fetch_registered_link(url: string, token: 'ask' | 'use' | 'no') {
        return this.fetch_registered(token, env => expand_short_link(url, env, ''));
    }

    private static async fetch_registered(token: 'ask' | 'use' | 'no', read: (env: GitHubEnvironment) => Promise<string>):
        Promise<{ code?: string, with_token: boolean, refused: boolean, error?: Error }> {
        let with_token = false;
        let refused = false;
        const env = {
            fetch: this.github.fetch,
            ask_github_token: async (address: string, limit_reached: boolean) => {
                const allowed = token === 'ask' ? await this.ask_github_token(address, limit_reached) :
                    token === 'use' ? settings.github_api_token || null : null;
                with_token ||= allowed !== null;
                refused ||= !limit_reached;
                return allowed;
            },
        };
        try {
            return { code: await read(env), with_token, refused };
        } catch (error) {
            return { with_token, refused, error };
        }
    }

    static public_url_github(url, use_jsDelivr = false) {
        return public_url_github(url, use_jsDelivr);
    }

    static public_url_github_from_jsDelivr(url) {
        return public_url_github_from_jsDelivr(url);
    }

    static public_url(url) {
        if (url.startsWith(consts.HACK_MD_DOMAIN)) {
            return this.public_url_hack_md(url);
        } else if (url.startsWith(consts.GITHUB_DOMAIN)) {
            return this.public_url_github(url);
        }
        throw new Error('Unknown domain: ' + url);
    }

    static split_with_limit(str: string, sep: string, limit: number) {
        return split_with_limit(str, sep, limit);
    }

    /** Asks before a recipe is saved for a short link, that everyone can read: if it has some key, the dialog says where. */
    static confirm_short_link(link: string, message: string, onconfirm: () => void) {
        const warning = secrets_warning(link, this.saved_keys());
        this.confirm({ title: warning ? 'Is there a key in the recipe?' : 'Confirm', message: warning ?? message, onconfirm });
    }

    /** The keys that the user saved in this browser (@LLMs/Register API Key, @DTDL/Register Azure Key, the GitHub token). */
    static saved_keys(): string[] {
        const read = (storage: Storage, name: string) => {
            try {
                return JSON.parse(storage.getItem(name) ?? 'null') ?? {};
            } catch {
                return {};
            }
        };
        return [settings.github_api_token, ...[localStorage, sessionStorage].flatMap(storage => [
            ...Object.values(read(storage, '@LLMs/API keys')),
            read(storage, '@DTDL/Azure credentials').client_secret,
        ])].filter((key): key is string => typeof key === 'string');
    }

    /** Ask the user to confirm (a dialog): true if confirmed. */
    static ask(message: string): Promise<boolean> {
        return new Promise(resolve => Utils.confirm({
            message,
            onconfirm: () => resolve(true),
            oncancel: () => resolve(false),
        }));
    }

    static compare_jsons(a, b) {
        if (a === b) return true;
        if (typeof a !== typeof b) return false;
        if (typeof a !== 'object' || a === null || b === null) return false;

        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        if (keysA.length !== keysB.length) return false;

        return keysA.every((key) => this.compare_jsons(a[key], b[key]));
    }

    /** Shows the warnings of clingo on the ingredient at `index` (set by Recipe, which knows the ingredients). */
    static clingo_warn: (index: number, warnings: ClingoFailure[]) => void = () => { /* no recipe */ };

    // the Mustache engine lives in $lib/core/mustache (no UI)
    static async expand_mustache_queries(part, message, index, multistage = false) {
        const clingo = new ClingoCalls((...args) => Utils.clingo_run(...args), warnings => Utils.clingo_warn(index, warnings));
        return expand_mustache_queries(clingo, (message) => Utils.snackbar(message, {color: 'warning'}), part, message, index, multistage);
    }

    static uuid() {
        return uuidv4().replaceAll('-', '_');
    }

    static async parse_relaxed_json(str: string) {
        return await parse_relaxed_json(str);
    }

    static lua_lib() {
        return lua_lib();
    }

    static lua_lib_string(prefix = 'string_') {
        return lua_lib_string(prefix);
    }

    static lua_lib_expression(prefix = 'expr') {
        return lua_lib_expression(prefix);
    }

    static capture_log() {
        // if already called, return immediately
        const the_console = console as Console & { uuid?: string };    // marked when its functions are replaced
        if (the_console.uuid === originalConsole.uuid) {
            return;
        }
        the_console.uuid = originalConsole.uuid;

        window.onerror = function (message, source, lineno, colno, error) {
            console.error(`Global Error Caught: ${message}`, {
                message,
                source,
                lineno,
                colno,
                error
            });
            return true;
        };
        window.onunhandledrejection = function (event) {
            console.error('Unhandled Promise Rejection: %s', event.reason);
        };


        function formatArgs(args) {
            if (args.length === 0) return [];

            const output = [];
            const styles = [''];
            const mainString = args[0]; // Base string
            let argIndex = 1; // Track argument position

            if (typeof mainString !== 'string') {
                return args.map((arg) => ({ text: JSON.stringify(arg, null, 2), style: '' }));
            }

            const formattedString = mainString.replace(/%([sdfoOc])/gs, (match, specifier) => {
                if (argIndex >= args.length) return match; // No corresponding argument

                let replacement;
                switch (specifier) {
                    case 's':
                        replacement = String(args[argIndex]);
                        break;
                    case 'd':
                        replacement = parseInt(args[argIndex]);
                        break;
                    case 'f':
                        replacement = parseFloat(args[argIndex]).toFixed(2);
                        break;
                    case 'o':
                        replacement = args[argIndex].outerHTML || '[DOM Element]';
                        break;
                    case 'O':
                        replacement = JSON.stringify(args[argIndex], null, 2);
                        break;
                    case 'c':
                        styles.push(args[argIndex]);
                        argIndex++;
                        return '%c';
                    default:
                        replacement = args[argIndex];
                }
                argIndex++;
                return replacement;
            });

            const parts = formattedString.split('%c');
            let styleIndex = 0;

            parts.forEach((part) => {
                output.push({ text: part, style: styles[styleIndex++] || '' });
            });

            return output;
        }

        function logToPage(type, ...args) {
            const formattedMessages = formatArgs(args);
            const logEntry = document.createElement('div');
            formattedMessages.forEach(({ text, style }) => {
                const span = document.createElement('span');
                span.textContent = text;
                if (style) span.style = style;
                logEntry.appendChild(span);
            });

            Utils.snackbar(`${type.toUpperCase()} - #${ui.processing_index + 1}`, {
                body: logEntry.outerHTML,
                html_body: true,
                position: 'bottom-left',
                color: type === 'warn' ? 'warning' : type === 'error' ? 'error' : 'info'
            });
        }

        // Override console methods
        console.log = (...args) => {
            originalConsole.log(...args);
            logToPage('log', ...args);
            originalConsole.log(Error().stack);
        };

        console.warn = (...args) => {
            originalConsole.warn(...args);
            logToPage('warn', ...args);
        };

        console.error = (...args) => {
            originalConsole.error(...args);
            logToPage('error', ...args);
        };
    }

    /** Download an object as JSON or YAML (according to the extension of the file), or a string as it is. */
    static async download(obj, filename) {
        const type = filename.split('.').pop();
        let text: string;
        if (typeof obj === 'string') {
            text = obj;
        } else if (type === 'json') {
            text = JSON.stringify(obj, null, 2);
        } else {
            const { dump } = await import('js-yaml');  // loaded on use
            text = dump(obj);
        }
        const dataStr = `data:text/${type};charset=utf-8,` + encodeURIComponent(text);

        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute('href', dataStr);
        downloadAnchorNode.setAttribute('download', filename);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    }
}


