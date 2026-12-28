/*
 * Run recipes in Node: the logic of the operations (Name.logic.ts) with clingo (WebAssembly), no UI.
 * Used by the command-line runner (cli.ts) and by tests. Needs Vite to be built or run (import.meta.glob, $lib).
 */
import { PrologRunner } from '$lib/operations/@preview/prolog';
import { python_worker, PythonRunner } from '$lib/operations/@preview/python';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setFlagsFromString } from 'node:v8';
import { Worker } from 'node:worker_threads';
import { v4 as uuidv4 } from 'uuid';
import type { Model } from '$lib/core/atoms';
import { explained, sources_of } from '$lib/core/clingo_errors';
import { CodeError, thrown } from '$lib/core/code_error';
import { javascript_problem } from '$lib/core/code_operation';
import { timeout_message } from '$lib/core/task_runner';
import { ClingoCalls, type ClingoOutput, type ClingoRun } from '$lib/core/clingo';
import { fetch_github_api, fetch_github_content } from '$lib/core/helpers';
import { expand_mustache_queries } from '$lib/core/mustache';
import type { OperationContext, OperationLogic } from '$lib/core/operation';
import { logic_apply, type Operations, RecipeError, run_ingredients, run_recipe, stopped_output } from '$lib/core/pipeline';
import { load_minizinc } from '$lib/node/minizinc';
import { expand_short_link, type Ingredient, type RecipeData } from '$lib/core/recipe_format';

/** Where clingo.wasm (or clingo64.wasm, with 64-bit addresses: up to 16 GB of memory, not 4) is: next to the bundle of the command line, or in the sources (tests). */
export function default_wasm_path(name = 'clingo') {
    const folder = import.meta.url.endsWith('.ts') ? '../clingo6/' : './clingo/';
    return fileURLToPath(new URL(`${folder}${name}.wasm`, import.meta.url));
}

/** Run clingo, stopping it after `timeout` seconds (none if not given). */
export type NodeClingoRun = (program: string, number?: number, options?: string[], timeout?: number) => Promise<ClingoOutput>;

/** The code of a worker: next to the bundle of the command line, or bundled now from the sources (tests). */
async function worker_source(name: 'clingo' | 'prolog' | 'python'): Promise<{ source: string | URL, eval: boolean }> {
    if (!import.meta.url.endsWith('.ts')) {
        return { source: new URL(`./${name}-worker.js`, import.meta.url), eval: false };
    }
    // bundled by Vite, as for the command line (CommonJS: workers given as code are scripts)
    const { build } = await import('vite');
    const bundle = await build({
        configFile: false, logLevel: 'silent',
        resolve: { alias: { $lib: fileURLToPath(new URL('..', import.meta.url)) } },
        build: {
            ssr: fileURLToPath(new URL(`./${name}.worker.ts`, import.meta.url)), write: false, minify: false,
            rollupOptions: { output: { format: 'cjs' } },
        },
    }) as { output: { code: string }[] };
    return { source: bundle.output[0].code, eval: true };
}

/**
 * clingo in a worker thread (the same module as the web worker of the browser): a run that exceeds its timeout is
 * stopped by terminating the worker, as in the browser, and the next run starts a new one. Runs are serialized.
 */
export async function node_clingo_run(wasm_path = default_wasm_path()): Promise<NodeClingoRun> {
    // V8 of Node 24 may crash when workers with WebAssembly are stopped (https://github.com/nodejs/node/issues/66366)
    setFlagsFromString('--no-wasm-code-gc');
    const { source, eval: is_eval } = await worker_source('clingo');
    let worker: Worker | null = null;
    const start = () => {
        const the_worker = new Worker(source, { eval: is_eval, workerData: { wasm_path } });
        the_worker.unref();     // an idle worker does not keep the process alive
        return the_worker;
    };

    const call = (program: string, number: number, options: string[], timeout?: number) =>
        new Promise<ClingoOutput>((resolve, reject) => {
            const the_worker = worker ??= start();
            the_worker.ref();
            const done = () => {
                clearTimeout(timer);
                the_worker.off('message', on_message);
                the_worker.off('error', on_error);
                the_worker.unref();
            };
            const on_message = (message: { result?: ClingoOutput, error?: string }) => {
                done();
                if (message.error !== undefined) {
                    reject(new Error(message.error));
                } else {
                    resolve(message.result!);
                }
            };
            const on_error = (error: Error) => {
                done();
                worker = null;
                reject(error);
            };
            const timer = timeout ? setTimeout(() => {
                done();
                worker = null;
                void the_worker.terminate();
                reject(new Error(timeout_message(timeout)));
            }, timeout * 1000) : undefined;
            the_worker.on('message', on_message);
            the_worker.on('error', on_error);
            the_worker.postMessage({ program, number, options });
        });

    let queue: Promise<unknown> = Promise.resolve();
    return (program, number = 1, options = [], timeout) => {
        const result = queue.then(() => call(program, number, options, timeout));
        queue = result.catch(() => undefined);
        return result;
    };
}

/** SWI Prolog in a worker thread, as in the web worker of the browser (Utils.run_prolog). */
async function node_prolog(): Promise<PrologRunner> {
    const { source, eval: is_eval } = await worker_source('prolog');
    return new PrologRunner((on_message, on_error) => {
        const worker = new Worker(source, { eval: is_eval });
        worker.on('message', on_message);
        worker.on('error', on_error);
        worker.on('exit', () => on_error(new Error('SWI Prolog ended before its answers')));
        return { send: task => worker.postMessage(task), stop: () => { void worker.terminate(); }, busy: busy => { if (busy) worker.ref(); else worker.unref(); } };
    });
}

/** Python in a worker thread, as in the web worker of the browser (Utils.run_python). Not a sandbox (see `allow_python`). */
async function node_python(): Promise<PythonRunner> {
    const { source, eval: is_eval } = await worker_source('python');
    const config = {
        indexURL: dirname(createRequire(import.meta.url).resolve('pyodide/package.json')),
        packageCacheDir: join(homedir(), '.cache', 'asp-chef', 'pyodide'),      // the libraries, downloaded when they are needed
    };
    return new PythonRunner((on_message, on_error) => {
        const worker = new Worker(source, { eval: is_eval, workerData: config });
        worker.on('message', on_message);
        worker.on('error', on_error);
        worker.on('exit', () => on_error(new Error('Python ended before its answer')));
        return { ...python_worker(message => worker.postMessage(message), () => { void worker.terminate(); }), busy: busy => { if (busy) worker.ref(); else worker.unref(); } };
    });
}

// the code of a JavaScript operation, as in the web worker of the browser (javascript.worker.ts)
const JAVASCRIPT_WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const thrown = ${thrown};
(async () => {
    try {
        const res = await new AsyncFunction('input', 'options', workerData.code)(workerData.input, workerData.options);
        parentPort.postMessage({ res });
    } catch (error) {
        parentPort.postMessage(thrown(error));
    }
})();
`;

/**
 * What the code of a JavaScript operation returns, in a worker thread, as the browser does in a web worker; the worker is
 * stopped after `timeout` seconds. Not a sandbox: the code runs with the rights of the user (see `allow_javascript`).
 */
export function node_javascript_run(code: string, input: Model[], options: unknown, timeout: number): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const worker = new Worker(JAVASCRIPT_WORKER, { eval: true, workerData: { code, input, options } });
        const timer = setTimeout(() => {
            void worker.terminate();
            reject(new Error(timeout_message(timeout)));
        }, timeout * 1000);
        const finish = () => { clearTimeout(timer); void worker.terminate(); };
        worker.on('message', (message) => {
            finish();
            if (message.err !== undefined) {
                reject(new CodeError(javascript_problem(message, code)));
            } else {
                resolve(message.res);
            }
        });
        worker.on('error', (error) => { finish(); reject(error); });
    });
}

export interface LoadedOperations {
    operations: Operations;
    /** Logic modules that cannot be loaded in Node, with the reason. */
    unavailable: Map<string, string>;
}

/** The logic of all operations; a module that fails to load (e.g., it needs a browser) is reported, not fatal. */
export async function load_operations(): Promise<LoadedOperations> {
    const modules = import.meta.glob<OperationLogic>('/src/lib/operations/**/*.logic.ts');
    const operations: Operations = new Map();
    const unavailable = new Map<string, string>();
    await Promise.all(Object.entries(modules).map(async ([path, load]) => {
        try {
            const logic = await load();
            operations.set(logic.operation, logic);
        } catch (error) {
            unavailable.set(path.slice('/src/lib/operations/'.length, -'.logic.ts'.length), String(error));
        }
    }));
    return { operations, unavailable };
}

export interface RunReport {
    output: Model[];
    /** Errors of ingredients: the last one can be what stopped the recipe, as in the browser. */
    errors: string[];
    /** Warnings of clingo (e.g., a function that is not defined). */
    warnings: string[];
    /** Notifications of ingredients (snackbar messages in the browser). */
    notifications: string[];
}

export interface NodeRunnerOptions {
    clingo_run: NodeClingoRun;
    operations: Operations;
    github_api_token?: string | null;
    /** Timeout of clingo, in seconds, as in the settings of the browser (default 5; Set Timeout changes it). */
    clingo_timeout?: number;
    /** Base URL of the server of ASP Chef (for @dumbo and @opa operations). */
    server_url?: string;
    /** API keys, by server (e.g., of LLMs). */
    api_keys?: Record<string, string>;
    /**
     * Run the code of JavaScript operations (default: no). In the browser the code is confined to a web worker; in
     * Node it runs with the rights of the user (files, network, processes): allow it only for recipes you trust.
     */
    allow_javascript?: boolean;
    /** The same for the code of Python operations, that can reach JavaScript. */
    allow_python?: boolean;
    /** No requests to the network: those of the ingredients fail. */
    no_network?: boolean;
}

/** Run a recipe in Node. */
export async function run_recipe_in_node(data: RecipeData, options: NodeRunnerOptions): Promise<RunReport> {
    const errors: string[] = [];
    const reported = new Map<number, unknown[]>();
    const take_errors = (index: number) => {
        const taken = reported.get(index) ?? [];
        reported.delete(index);
        return taken;
    };
    const known = new Set<unknown>();
    const add_error = (index: number, ingredient: Ingredient, error: unknown) => {
        if (error instanceof Error && known.has(error)) {
            return;     // of an ingredient of a nested recipe: it is also the error of that recipe
        }
        known.add(error);
        explained(error, () => sources_of(data.recipe.with(index, ingredient), index, data.input));
        errors.push(`#${index + 1}. ${ingredient.operation}: ${error instanceof Error ? error.message : error}`);
    };
    const notifications: string[] = [];
    const stored = new Map<string, Model[]>();
    let prolog: Promise<PrologRunner> | undefined;      // for all the models of the recipe
    let python: Promise<PythonRunner> | undefined;
    const clingo_options = new Map<string, string>();
    const run: ClingoRun = (program, number, extra = []) =>
        options.clingo_run(program, number, [...extra, ...Array.from(clingo_options, ([key, value]) => `${key}${value}`)],
            config.clingo_timeout);
    const clingo = new ClingoCalls(run);
    const warnings = new Set<string>();
    const remote_uuid = uuidv4();
    const config = {
        clingo_timeout: options.clingo_timeout ?? 5,
        change_clingo_option: (key: string, value: string) => { clingo_options.set(key, value); },
        cache_policy: 'default' as RequestCache,
        remote_uuid,
        server_url: options.server_url ?? 'http://localhost:8000',
    };
    // Node's fetch has no HTTP cache: the cache policy is ignored
    const node_fetch = (url: string, init: RequestInit = {}) => {
        if (options.no_network) {
            return Promise.reject(new Error(`No network here: ${url} is not requested`));
        }
        const { cache: _cache, ...rest } = init;
        return fetch(url, rest);
    };
    const github = { fetch: node_fetch, github_api_token: options.github_api_token };
    const notify = (message: string) => { notifications.push(message); };

    const context = (index: number, ingredient: Ingredient): OperationContext => {
        const clingo = new ClingoCalls(run, found => found.forEach(warning => warnings.add(`#${index + 1}. ${ingredient.operation}: ` +
            explained(warning, () => sources_of(data.recipe.with(index, ingredient), index, data.input)).message)));
        return {
            index,
            id: ingredient.id,
            show: async () => undefined,
            // as in the browser: the error is also added to `result`, as a model with one "atom" (the message)
            error: (error, result = null) => {
                add_error(index, ingredient, error);
                reported.set(index, [...reported.get(index) ?? [], error]);
                result?.push([{ str: `${error}` } as Model[number]]);
            },
            notify,
            clingo,
            config,
            fetch: node_fetch,
            remember: (_key, load) => load(),     // the recipe runs once
            fetch_github_api: (url) => fetch_github_api(github, url),
            fetch_github_content: (url, predicate = null, url_is_public = false) =>
                fetch_github_content(github, url, predicate,
                    url_is_public),
            expand_mustache_queries: (part, message, multistage = false) =>
                expand_mustache_queries(clingo, notify, part, message, index, multistage),
            store: {
                set: (key, models) => { stored.set(key, models); },
                get: (key) => stored.get(key),
            },
            invalidate_cached_output: () => { /* nothing is cached */ },
            run_javascript: async (code, input, javascript_options) => {
                if (!options.allow_javascript) {
                    throw new Error('JavaScript operations run in Node only if allowed (--allow-javascript): ' +
                        'the code would run with your rights, allow it only for recipes you trust');
                }
                return node_javascript_run(code, input, javascript_options, config.clingo_timeout);
            },
            run_python: async (code, input, python_options) => {
                if (!options.allow_python) {
                    throw new Error('Python operations run in Node only if allowed (--allow-python): ' +
                        'the code would run with your rights, allow it only for recipes you trust');
                }
                return (await (python ??= node_python())).run({ code, input, options: python_options }, config.clingo_timeout);
            },
            run_prolog: async task => (await (prolog ??= node_prolog())).run(task, config.clingo_timeout),
            load_minizinc,
            api_key: async (server) => {
                const key = options.api_keys?.[server];
                if (key === undefined) {
                    throw new Error(`No API key for ${server}`);
                }
                return key;
            },
            expand_short_link: (url) => expand_short_link(url, github),
            // the ingredients of a nested recipe report their errors at this index
            run_ingredients: (ingredients, input, progress) => run_ingredients(ingredients, input, {
                apply: (_index, nested, models) => apply(index, nested, models),
                take_errors: () => take_errors(index),
                hooks: {
                    threw: (_index, nested, error) => add_error(index, nested, error),
                    computed: (_index, _ingredient, output) => progress?.(output),
                },
            }, () => index),
        };
    };
    const apply = logic_apply(options.operations, context);
    const output = await run_recipe(data.recipe, data.input, data.encode_input, { clingo, apply, take_errors, hooks: { threw: add_error } })
        .catch(error => {
            if (error instanceof RecipeError && error.index !== undefined) {
                return stopped_output(error);       // as in the browser
            }
            throw error;
        });
    return { output, errors, warnings: [...warnings], notifications };
}

