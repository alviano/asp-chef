/*
 * The contract between the pipeline and the logic of an operation (`Name.logic.ts` next to `Name.svelte`).
 *
 * The logic of an operation must not import Svelte components, `$lib/recipe`, `$lib/utils` or `$lib/state.svelte`:
 * whatever it needs from the environment (clingo, the network, the UI of the operation) comes from the context, so
 * that it can run in unit tests and, later, outside the browser.
 */
import type { Model } from '$lib/core/atoms';
import type { TemplateDescription } from '$lib/core/templates';
import type { PrologTask } from '$lib/operations/@preview/prolog';
import type { Ingredient } from '$lib/core/recipe_format';

export interface DefaultExtraOption<T = unknown> {
    default: T;
    description: string;
    type: string;
}

/** Default options of an operation; groups of options can be nested (e.g., `at_terms` in IntrospectionTerms). */
export type DefaultExtraOptions = { [key: string]: DefaultExtraOption | DefaultExtraOptions };

/**
 * An option of an operation, with its default value: the type of the value is inferred from the default, with
 * literals widened (`''` is a string) and `[]` taken as a list of strings (give the type for other lists:
 * `Option<[string, string][]>([], ...)`).
 */
export function Option<T>(default_value: T, description: string, type: string): DefaultExtraOption<Widen<T>> {
    return {
        default: default_value as Widen<T>,
        description,
        type,
    };
}

// a single literal is widened ('' is a string); a union given as type is kept (Option<RequestCache>('default', ...))
type Widen<T> = [T] extends [unknown[]] ? ([T[number]] extends [never] ? string[] : IsAny<T[number]> extends true ? string[] : T)
    : [T] extends [boolean] ? boolean
    : [T] extends [number] ? (IsUnion<T> extends true ? T : number)
    : [T] extends [string] ? (IsUnion<T> extends true ? T : string)
    : T;
// `[]` is never[] in strict mode, any[] otherwise (the project is not strict)
type IsAny<T> = 0 extends 1 & T ? true : false;
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never;

/**
 * The options of an operation, from its default extra options: `options: Options<typeof default_extra_options>` in
 * `apply`. The common options (apply, stop, show...) are handled by the pipeline, not by the operation.
 */
export type Options<D> = {
    [K in keyof D]: D[K] extends DefaultExtraOption<infer T> ? T : D[K] extends DefaultExtraOptions ? Options<D[K]> : never;
};

/** The default values of options (nested groups of options give nested objects). */
export function get_defaults<D extends DefaultExtraOptions>(options: D): Options<D> {
    return Object.fromEntries(
        Object.entries(options).map(([key, value]) => {
            if (value && typeof value === 'object' && value.default === undefined) {
                return [key, get_defaults(value as DefaultExtraOptions)];
            }
            return [key, (value && typeof value === 'object' && 'default' in value) ? value.default : value];
        })
    ) as Options<D>;
}

/** Clingo, as offered to operations (models are lists of atoms as strings, to be parsed with `parse_atoms`). */
export interface Clingo {
    search_model(program: string): Promise<string[]>;
    search_models(program: string, number: number, raises: boolean, include_lua_chef_lib?: boolean): Promise<string[][]>;
    search_optimal_models(program: string, number: number, raises: boolean, cost_predicate?: string): Promise<string[][]>;
    cautious_consequences(program: string): Promise<string[]>;
    brave_consequences(program: string): Promise<string[]>;
    reify_program(program: string): Promise<string[]>;
    expand_templates(program: string): Promise<string>;
    describe_templates(program: string): Promise<TemplateDescription[]>;
}

/** Settings that operations of the recipe can change for the following operations (reset at every run). */
export interface Config {
    /** Timeout of clingo, in seconds. */
    clingo_timeout: number;
    /** Add a command-line option to the next clingo runs, e.g. `change_clingo_option('--configuration=', 'jumpy')`. */
    change_clingo_option(key: string, value: string): void;
    /** HTTP cache policy of `OperationContext.fetch`. */
    cache_policy: RequestCache;
    /** Identifier of this client for the remote servers (clingo, dumbo, opa). */
    readonly remote_uuid: string;
    /** Base URL of the server of ASP Chef (for @dumbo and @opa operations). */
    readonly server_url: string;
}

export interface OperationContext {
    /** Position of the ingredient in the recipe. */
    index: number;
    /** Identifier of the ingredient (the UI of the operation is registered under this id). */
    id: string;
    /**
     * Send data to the UI of the ingredient, if it is shown (e.g., the input, for the user to select predicates):
     * the arguments are passed to the function given to `Recipe.show_in_view`.
     * Nothing happens if there is no UI (e.g., headless mode).
     * Returns what the UI returns (e.g., an image rendered from the input), undefined if there is no UI.
     */
    show(...data: unknown[]): Promise<any>;
    /** Report an error for the ingredient; if `result` is given, the error is also added to it as a model. */
    error(error: unknown, result?: Model[] | null): void;
    /** Show a short message to the user (a snackbar in the browser). */
    notify(message: string, options?: Record<string, unknown>): void;
    clingo: Clingo;
    config: Config;
    /** `fetch` with the cache policy of the recipe. */
    fetch(url: string, init?: RequestInit): Promise<Response>;
    /**
     * The value of `load`, or the one of a call in the last minutes with the same key (according to the cache policy):
     * for downloads from sites that limit the requests. The value is shared: don't change it.
     */
    remember<T>(key: string, load: () => Promise<T>): Promise<T>;
    /** A request to the API of GitHub, with the token of the user if it is needed (and, in the browser, allowed). */
    fetch_github_api(url: string): Promise<Response>;
    /** The content of a GitHub file, Base64-encoded, wrapped in `predicate` if given (an atom), or as a string. */
    fetch_github_content(url: string, predicate?: string | null, url_is_public?: boolean): Promise<any>;
    /** Expand the Mustache queries in `message`, evaluated on the atoms of `part` (see the Markdown operation). */
    expand_mustache_queries(part: Model, message: string, multistage?: boolean): Promise<string>;
    /** Models saved by Store operations, by key, for Restore operations. */
    store: {
        set(key: string, models: Model[]): void;
        get(key: string): Model[] | undefined;
    };
    /** Don't reuse the cached output of this ingredient and of the following ones in the next run. */
    invalidate_cached_output(): void;
    /** What JavaScript code (of a Javascript operation) returns for the input, isolated from the page (a web worker). */
    run_javascript(code: string, input: Model[], options: unknown): Promise<unknown>;
    /** The same for Python code. The first run waits for Python, and its time does not count. */
    run_python(code: string, input: Model[], options: unknown): Promise<unknown>;
    /**
     * Run the recipe again from this ingredient every `seconds` (null: no longer), as Timer does. Missing where a
     * recipe runs once (the command line).
     */
    rerun_every?(seconds: number | null): void;
    /**
     * The answers of SWI Prolog to a query, as the terms of an atom; a program that takes longer than the timeout of clingo is
     * stopped. Its programs can run JavaScript: isolated from the page (a web worker), as for `run_javascript`.
     */
    run_prolog(task: PrologTask): Promise<string[][]>;
    /** The module `minizinc`, ready to run; if missing, it is loaded from its CDN. */
    load_minizinc?(): Promise<any>;
    /** The API key for a server (e.g., of an LLM); in the browser, the user is asked before a stored key is used. */
    api_key(server: string): Promise<string>;
    /** The full URL of a recipe, if `url` is a short link (fetched from GitHub); `url` otherwise. */
    expand_short_link(url: string): Promise<string>;
    /** The full URL of the saved copy of a recipe that the user registered with this name and address (in the browser). */
    saved_recipe?(name: string, url: string): Promise<string | undefined>;
    /**
     * Apply `ingredients` to `input`, as a recipe does (a nested recipe): errors of their operations are reported for
     * this ingredient. `progress` receives the output of each applied ingredient.
     */
    run_ingredients(ingredients: Ingredient[], input: Model[], progress?: (output: Model[]) => void): Promise<Model[]>;
}

/** What a `Name.logic.ts` module exports. */
export interface OperationLogic {
    operation: string;
    default_extra_options: DefaultExtraOptions;
    apply(input: Model[], options: any, context: OperationContext): Promise<Model[]>;
    /** The output of the operation must not be cached (e.g., it changes the Config, or depends on time). */
    uncachable?: boolean;
}

/** What helpers calling the server of ASP Chef need (an OperationContext has it). */
export type ServerAccess = Pick<OperationContext, 'fetch'> & { config: Pick<Config, 'server_url'> };
