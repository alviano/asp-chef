/*
 * Run recipes in Node: the logic of the operations (Name.logic.ts) with clingo-wasm, no UI.
 * Used by the command-line runner (cli.ts) and by tests. Needs Vite to be built or run (import.meta.glob, $lib).
 */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type { Model } from '$lib/core/atoms';
import { ClingoCalls, type ClingoRun } from '$lib/core/clingo';
import { fetch_github_content } from '$lib/core/helpers';
import { expand_mustache_queries } from '$lib/core/mustache';
import type { OperationContext, OperationLogic } from '$lib/core/operation';
import { logic_apply, type Operations, run_ingredients, run_recipe } from '$lib/core/pipeline';
import { expand_short_link, type Ingredient, type RecipeData } from '$lib/core/recipe_format';

/** Where clingo.wasm is (by default, the one of the clingo-wasm package, as in the browser). */
function default_wasm_path() {
    return createRequire(import.meta.url).resolve('clingo-wasm/dist/clingo.wasm');
}

/** clingo in this process (the same module as the web worker of the browser). */
export async function node_clingo_run(wasm_path = default_wasm_path()): Promise<ClingoRun> {
    // the Emscripten module uses require() and __dirname when it runs in Node, which ES modules do not have
    (globalThis as any).require ??= createRequire(import.meta.url);
    (globalThis as any).__dirname ??= dirname(wasm_path);
    const wasmBinary = await readFile(wasm_path);
    const { init } = await import('$lib/clingo.module');
    const run = await init({ wasmBinary } as any);
    return async (program, number = 1, options = []) => run(program, number, options);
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
    /** Errors reported by ingredients (they do not stop the recipe, as in the browser). */
    errors: string[];
    /** Notifications of ingredients (snackbar messages in the browser). */
    notifications: string[];
}

export interface NodeRunnerOptions {
    clingo_run: ClingoRun;
    operations: Operations;
    github_api_token?: string | null;
    /** Timeout of clingo, in seconds, as in the settings of the browser (not enforced in Node yet). */
    clingo_timeout?: number;
    /** Base URL of the server of ASP Chef (for @dumbo and @opa operations). */
    server_url?: string;
    /** API keys, by server (e.g., of LLMs). */
    api_keys?: Record<string, string>;
}

/** Run a recipe in Node. */
export async function run_recipe_in_node(data: RecipeData, options: NodeRunnerOptions): Promise<RunReport> {
    const errors: string[] = [];
    const notifications: string[] = [];
    const stored = new Map<string, Model[]>();
    const clingo_options = new Map<string, string>();
    const run: ClingoRun = (program, number, extra = []) =>
        options.clingo_run(program, number, [...extra, ...Array.from(clingo_options, ([key, value]) => `${key}${value}`)]);
    const clingo = new ClingoCalls(run);
    const remote_uuid = uuidv4();
    const config = {
        clingo_timeout: options.clingo_timeout ?? 5,
        change_clingo_option: (key: string, value: string) => { clingo_options.set(key, value); },
        cache_policy: 'default' as RequestCache,
        remote_uuid,
        github_api_token: options.github_api_token ?? null,
        server_url: options.server_url ?? 'http://localhost:8000',
    };
    // Node's fetch has no HTTP cache: the cache policy is ignored
    const node_fetch = (url: string, init: RequestInit = {}) => {
        const { cache: _cache, ...rest } = init;
        return fetch(url, rest);
    };
    const notify = (message: string) => { notifications.push(message); };

    const context = (index: number, ingredient: Ingredient): OperationContext => ({
            index,
            id: ingredient.id,
            show: async () => undefined,
            // as in the browser: the error is also added to `result`, as a model with one "atom" (the message)
            error: (error, result = null) => {
                errors.push(`#${index + 1}. ${ingredient.operation}: ${error instanceof Error ? error.message : error}`);
                result?.push([{ str: `${error}` } as Model[number]]);
            },
            notify,
            clingo,
            config,
            fetch: node_fetch,
            fetch_github_content: (url, predicate = null, url_is_public = false) =>
                fetch_github_content({ fetch: node_fetch, github_api_token: config.github_api_token }, url, predicate,
                    url_is_public),
            expand_mustache_queries: (part, message, multistage = false) =>
                expand_mustache_queries(clingo, notify, part, message, index, multistage),
            store: {
                set: (key, models) => { stored.set(key, models); },
                get: (key) => stored.get(key),
            },
            invalidate_cached_output: () => { /* nothing is cached */ },
            run_javascript: async () => {
                throw new Error('JavaScript operations are not available in Node yet');
            },
            api_key: async (server) => {
                const key = options.api_keys?.[server];
                if (key === undefined) {
                    throw new Error(`No API key for ${server}`);
                }
                return key;
            },
            expand_short_link: (url) => expand_short_link(url, { fetch: node_fetch, github_api_token: config.github_api_token }),
            // the ingredients of a nested recipe report their errors at this index
            run_ingredients: (ingredients, input, progress) => run_ingredients(ingredients, input, {
                apply: (_index, nested, models) => apply(index, nested, models),
                hooks: { computed: (_index, _ingredient, output) => progress?.(output) },
            }, () => index),
        });
    const apply = logic_apply(options.operations, context);
    const output = await run_recipe(data.recipe, data.input, data.encode_input, { clingo, apply });
    return { output, errors, notifications };
}

