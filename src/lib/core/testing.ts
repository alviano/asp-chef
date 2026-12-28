/*
 * A context for unit tests of the logic of operations: it records what the logic shows and reports.
 */
import {type Clingo, type DefaultExtraOptions, type OperationContext, type Options, get_defaults} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";

export interface TestContext extends OperationContext {
    shown: unknown[];
    errors: unknown[];
    notifications: string[];
    clingo_options: [string, string][];
    stored: Map<string, Model[]>;
}

function unavailable(what: string) {
    return async () => { throw new Error(`${what} is not available in this test`); };
}

/** A clingo whose methods all fail: tests replace the methods they expect. */
export const no_clingo: Clingo = {
    search_model: unavailable('clingo'),
    search_models: unavailable('clingo'),
    search_optimal_models: unavailable('clingo'),
    cautious_consequences: unavailable('clingo'),
    brave_consequences: unavailable('clingo'),
    reify_program: unavailable('clingo'),
    expand_templates: unavailable('clingo'),
    describe_templates: unavailable('clingo'),
};

export function test_context(overrides: Partial<OperationContext> = {}): TestContext {
    const shown: unknown[] = [];
    const errors: unknown[] = [];
    const notifications: string[] = [];
    const clingo_options: [string, string][] = [];
    const stored = new Map<string, Model[]>();
    return {
        index: 0,
        id: 'test-ingredient',
        // one entry per call: the data, or the list of data if more than one is shown
        show: async (...data) => { shown.push(data.length === 1 ? data[0] : data); },
        error: (error, result = null) => {
            errors.push(error);
            result?.push([{str: String(error)}]);
        },
        notify: (message) => { notifications.push(message); },
        clingo: no_clingo,
        config: {
            clingo_timeout: 5,
            change_clingo_option: (key, value) => { clingo_options.push([key, value]); },
            cache_policy: 'default',
            remote_uuid: 'test-client',
            server_url: 'http://localhost:8000',
        },
        fetch: unavailable('the network'),
        remember: (_key, load) => load(),
        fetch_github_api: overrides.fetch ?? unavailable('the network'),
        fetch_github_content: unavailable('the network'),
        expand_mustache_queries: unavailable('clingo (Mustache queries)'),
        store: {
            set: (key, models) => { stored.set(key, models); },
            get: (key) => stored.get(key),
        },
        invalidate_cached_output: () => { /* nothing is cached in tests */ },
        run_javascript: unavailable('JavaScript (a web worker)'),
        run_python: unavailable('Python (a web worker)'),
        run_prolog: unavailable('SWI Prolog (a web worker)'),
        api_key: unavailable('API keys'),
        expand_short_link: async (url) => url,
        run_ingredients: unavailable('nested recipes'),
        ...overrides,
        shown,
        errors,
        notifications,
        clingo_options,
        stored,
    };
}

/** Models from lists of atoms, e.g. `models(['a', 'b(1)'], ['c'])`. */
export function models(...atoms: string[][]): Model[] {
    return atoms.map(model => parse_atoms(model));
}

/** The atoms of models as strings, for comparisons. */
export function strings(the_models: Model[]): string[][] {
    return the_models.map(model => model.map(atom => atom.str));
}

/** The options of an operation: its defaults, with the given values (as an ingredient added in the app, then edited). */
export function options_of<D extends DefaultExtraOptions>(defaults: D, values: Partial<Options<D>> = {}): Options<D> {
    return {...get_defaults(defaults), ...values};
}
