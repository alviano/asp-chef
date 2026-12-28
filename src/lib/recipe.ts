import {INTERCEPTOR} from "$lib/insertion";
import {decode_after, decode_places, encode_places, type Place, type View, decode_page_colors, type PageColors} from "$lib/view";
import {get} from "svelte/store";
import {type Component, tick} from "svelte";
import {Utils} from "$lib/utils";
import {recipe} from "$lib/stores";
import {settings, snapshot, ui} from "$lib/state.svelte";
import {consts} from "$lib/consts";
import {v4 as uuidv4} from 'uuid';
import {Base64} from "js-base64";

import {type Model, process_input} from "$lib/core/atoms";
import {ClingoCalls} from "$lib/core/clingo";
import {ClingoFailure, type ErrorPlace, explained, sources_of} from "$lib/core/clingo_errors";
import {resolve} from "$app/paths";
import {link_examples} from "$lib/core/doc_examples";
import {decode_recipe_json, encode_recipe_json, expand_short_link, type Ingredient, input_of, RECIPE_FORMAT_VERSION} from "$lib/core/recipe_format";
import {LLMs} from "$lib/operations/@LLMs/llms";
import {type DefaultExtraOptions, get_defaults, Option, type OperationContext, type OperationLogic} from "$lib/core/operation";
import {show_part} from "$lib/phone.svelte";
import {selection, show_changed} from "$lib/selection.svelte";
import {remember_operation} from "$lib/recent_operations";
import {end_step, forget_history, go_back, name_step, recipe_history} from "$lib/history.svelte";
import {link_of} from "$lib/ingredient_clipboard";
import {all_skipped, duplicated, exploded, grouped, is_ingredient, moved, pasted, removed, renames, restores_outside, skipped, ungrouped} from "$lib/selected";
import {RESTORE, restore_problem, store_above} from "$lib/stored";
import {RecipeError, run_ingredients, run_recipe, stopped_output} from "$lib/core/pipeline";

// moved to $lib/core (no UI), re-exported for existing code
export type {Atom, Model} from "$lib/core/atoms";
export {Option};
export type {DefaultExtraOption, DefaultExtraOptions} from "$lib/core/operation";

export type {Ingredient};

/** The module of a component of an operation. */
interface OperationComponent {
    default: Component;
    default_extra_options?: DefaultExtraOptions;
}

export type CodeLanguage = 'Javascript' | 'Python';

/** The operations that run the code of registered ones, and the start of the names of these. */
const REGISTERED_CODE = {
    Javascript: {operation: 'Javascript', prefix: '&js-'},
    Python: {operation: '@preview/Python', prefix: '&py-'},
};

/**
 * An operation of the user, with its code, in the local storage of the browser. It is shared by all the versions of ASP Chef:
 * each language has its own setting, as version 1 would run everything in `registered-javascript` as JavaScript.
 */
export interface RegisteredCode {
    /** Not in the operations saved by other versions: it is given by the setting. */
    language: CodeLanguage;
    prefix: string;
    name: string;
    url: string;
    code: string;
    doc: string;
    options: string[];
    /** The user allowed the token of GitHub to read this file. */
    with_token?: boolean;
    /** The user keeps this version: no checks. */
    fixed?: boolean;
    /** The fingerprint of the update that the user skipped. */
    skipped?: string;
}

/** A recipe registered as an operation, in the local storage of the browser (shared by all the versions of ASP Chef). */
export interface RegisteredRecipe {
    name: string;
    url: string;
    remappable_predicates: string[];
    doc: string;
    /**
     * If `url` is a short link, the recipe it led to (a link without the domain), and the fingerprint of the update that
     * the user skipped. By version of the format: a short link can lead to different recipes in the versions of ASP Chef.
     */
    copies?: Record<number, { link: string, skipped?: string }>;
    /** The user allowed the token of GitHub to read the short link. */
    with_token?: boolean;
    /** The user keeps this version: no checks. */
    fixed?: boolean;
}

export class Recipe {
    private static _operation_types = new Map();
    private static _operation_components = new Map();
    private static _operation_keys = [];
    private static _operation_default_extra_options = new Map();
    // documentation of the operations, fetched on first use (e.g., when a popover shows it): about 140 files
    private static _operation_doc = new Map<string, string | Promise<string>>();
    private static uncachable_operations_types = new Set();
    private static _remote_code_operations = new Map<string, RegisteredCode>();
    private static _remote_recipe_operations = new Map<string, RegisteredRecipe>();
    private static last_serialization = null;
    private static cached_output = [];
    private static input_models: Model[] = [];      // what the first ingredient received
    // the smallest index invalidated since the current run started (e.g., an ingredient was edited): from there on, the
    // run computes outputs of the old recipe, which must not be cached
    private static stale_from = Infinity;
    private static aborted = false;
    // the models of each Store, and the ingredient of the recipe that stored them
    private static stores = new Map<string, {models: Model[], owner: string}>();
    // UI of ingredients that receive data from the logic of their operation (OperationContext.show), by id
    private static views = new Map<string, (...data: unknown[]) => unknown>();
    // data sent to ingredients whose UI was not mounted yet (components are loaded lazily): given to their view later
    private static pending_views = new Map<string, unknown[]>();
    // components of operations, loaded when first needed (operation_component, load_operation_component)
    private static _component_loaders = new Map<string, () => Promise<OperationComponent>>();

    // how long each ingredient took, by id: Infinity if it did not finish (e.g., it was stopped by a change)
    private static durations = new Map<string, number>();

    /** Whether what has to be computed again took a short time in the last run: there is no need to wait for more changes. */
    static is_quick(): boolean {
        const time = (this.recipe as Ingredient[]).reduce((sum, {id, options}, index) =>
            sum + (options.apply && this.cached_output[index] === undefined ? this.durations.get(id) ?? 0 : 0), 0);
        return time < consts.QUICK_BAKING_TIME;
    }

    private static get recipe() {
        return get(recipe);
    }

    static operations(filter: string) {
        this._sort_operation_keys();
        let matches: (key: string) => boolean;
        try {
            const regex = new RegExp(filter, 'i');
            matches = (key) => regex.test(key);
        } catch {
            // not a regular expression (e.g., "(" while typing): plain text
            const text = filter.toLowerCase();
            matches = (key) => key.toLowerCase().includes(text);
        }
        return this._operation_keys.filter(matches);
    }

    /** The component of an operation, if it is already loaded (see `load_operation_component`). */
    static operation_component(operation_type: string) {
        return this._operation_components.get(this.operation_type_filename(operation_type));
    }

    /** The component of an operation, loaded if needed; undefined for unknown operations. */
    static async load_operation_component(operation_type: string) {
        const key = this.operation_type_filename(operation_type);
        if (!this._operation_components.has(key)) {
            const loader = this._component_loaders.get(key);
            if (loader === undefined) {
                return undefined;
            }
            const component = await loader();
            this._operation_components.set(key, component.default);
        }
        return this._operation_components.get(key);
    }

    /**
     * Load the components of the ingredients of the recipe (and wait until they are mounted). A component that cannot
     * be loaded does not stop the recipe, which needs only the logic: its ingredient shows the error (LazyOperation).
     */
    static async load_components_of_recipe() {
        await Promise.allSettled(this.recipe.map(ingredient => Promise.all([
            this.load_operation_component(ingredient.operation),
            this.load_operation_component(`@deprecated/${ingredient.operation}`),
        ])));
        await tick();
    }

    /**
     * Load the operations: their logic (Name.logic.ts), and the components of the operations without a logic module
     * (they register their operation). The other components are loaded when needed (`load_operation_component`).
     */
    static async load_operation_components(
        feedback: (processed: number, total: number, file: string, skip: boolean, error?: string) => void = () => { /* empty */ },
    ) {
        const prefix = '/src/lib/operations/'.length;
        // eager: the logic modules are small and all needed at startup (one file instead of more than 100 requests);
        // large libraries are imported by them when an operation runs
        const logic_modules = Object.entries(import.meta.glob<OperationLogic>('/src/lib/operations/**/*.logic.ts',
            {eager: true})).map(([path, logic]) => [path, async () => logic] as const);
        const keys_with_logic = new Set(logic_modules.map(([path]) => path.slice(prefix, -'.logic.ts'.length)));
        const components = Object.entries(import.meta.glob([
          '/src/lib/operations/**/*.svelte',
          '!**/+*.svelte'
        ]));
        const eager_components = [];
        for (const [path, loader] of components) {
            const key = path.slice(prefix, -'.svelte'.length);
            this._component_loaders.set(key, loader as () => Promise<OperationComponent>);
            if (!keys_with_logic.has(key)) {
                eager_components.push(key);
            }
        }
        const registered = (operations: Record<string, unknown>, language: CodeLanguage) =>
            Object.entries(operations as Record<string, RegisteredCode>).map(([key, value]): [string, RegisteredCode] => [key, {...value, language}]);
        this._remote_code_operations = new Map([
            ...registered(settings.registered_javascript, 'Javascript'), ...registered(settings.registered_python, 'Python')]);
        this._remote_recipe_operations = new Map(Object.entries(settings.registered_recipes as Record<string, RegisteredRecipe>));
        const total = logic_modules.length + eager_components.length +
            this._remote_code_operations.size + this._remote_recipe_operations.size;
        let processed = 0;
        feedback(processed, total, '', true, null);
        await Promise.all([
            ...logic_modules.map(async ([path, load]) => {
                const logic = await load();
                this.register_operation_logic(logic);
                this._operation_default_extra_options.set(this.operation_type_filename(logic.operation),
                    logic.default_extra_options);
                processed++;
                feedback(processed, total, path.slice(prefix, -'.logic.ts'.length), false, null);
            }),
            ...eager_components.map(async key => {
                const component = await this._component_loaders.get(key)();
                this._operation_components.set(key, component.default);
                this._operation_default_extra_options.set(key, component.default_extra_options);
                processed++;
                feedback(processed, total, key, false, null);
            }),
        ]);

        // the saved code is used: updates are proposed to the user (see registered.svelte.ts)
        for (const [key, value] of [...this._remote_code_operations.entries()]) {
            this._add_remote_code_operation(value);
            processed++;
            feedback(processed, total, key, false, null);
        }

        for (const [key, value] of [...this._remote_recipe_operations.entries()]) {
            this._add_remote_recipe_operation(value);
            processed++;
            feedback(processed, total, key, false, null);
        }
    }

    static has_operation_type(key: string): boolean {
        return this._operation_types.has(key);
    }

    static _sort_operation_keys() {
        if (this._operation_keys.length !== this._operation_types.size) {
            this._operation_keys = Array.from(this._operation_types.keys()).sort((a, b) => {
                if (['@', '#', '&'].includes(a[0])) {
                    return ['@', '#'].includes(b[0]) ? a.localeCompare(b) : 1;
                }
                return ['@', '#', '&'].includes(b[0]) ? -1 : a.localeCompare(b);
            });
        }
    }

    static async markdown_doc(operation: string) {
        const response = await fetch(`doc/${this.operation_type_filename(operation)}.md`);
        return await response.text();
    }

    static register_operation_type(
        operation: string,
        apply: (input: Model[], options: any, index: number, id: string) => Promise<Model[]>,
    ) {
        this._operation_types.set(operation, apply);
    }

    /** Register an operation whose logic is in a `Name.logic.ts` module (see `$lib/core/operation`). */
    static register_operation_logic(logic: OperationLogic) {
        this.register_operation_type(logic.operation, (input, options, index, id) =>
            logic.apply(input, options, this.operation_context(index, id)));
        if (logic.uncachable) {
            this.new_uncachable_operation_type(logic.operation);
        }
    }

    /** The environment of the logic of an operation, in the browser. */
    static operation_context(index: number, id: string): OperationContext {
        return {
            index,
            id,
            show: async (...data) => {
                const view = this.views.get(id);
                if (view === undefined) {
                    this.pending_views.set(id, data);  // the component is not mounted (yet)
                    return undefined;
                }
                try {
                    return await view?.(...data);
                } catch (error) {
                    // as before the logic was separated: a failure of the UI does not stop the recipe
                    console.error(`#${index + 1}. view of the ingredient failed:`, error);
                }
            },
            error: (error, result = null) => {
                this.reported.set(index, [...this.reported.get(index) ?? [], error]);
                this.set_errors_at_index(index, error as string, result);
            },
            notify: (message, options) => Utils.snackbar(message, {color: 'warning', ...options}),
            clingo: new ClingoCalls((...args) => Utils.clingo_run(...args), warnings => this.add_warnings(index, warnings)),
            config: {
                get clingo_timeout() { return Utils.clingo_timeout; },
                set clingo_timeout(value) { Utils.clingo_timeout = value; },
                change_clingo_option: (key, value) => Utils.change_clingo_option(key, value),
                get cache_policy() { return Utils.browser_cache_policy; },
                set cache_policy(value) { Utils.browser_cache_policy = value; },
                get remote_uuid() { return settings.clingo_remote_uuid; },
                get server_url() { return settings.server_url; },
            },
            fetch: (url, init = {}) => fetch(url, {cache: Utils.browser_cache_policy, ...init}),
            remember: (key, load) => Utils.remember(key, load),
            fetch_github_api: (url) => Utils.fetch_github_api(url),
            fetch_github_content: (url, predicate = null, url_is_public = false) =>
                Utils.fetch_github_content(url, predicate, url_is_public),
            expand_mustache_queries: (part, message, multistage = false) =>
                Utils.expand_mustache_queries(part, message, index, multistage),
            store: {
                set: (key, models) => this.store(key, models, index),
                get: (key) => this.restore(key, index),
            },
            invalidate_cached_output: () => this.clear_cached_output(index),
            rerun_every: (seconds) => this.rerun_every(id, seconds),
            run_javascript: (code, input, options) => Utils.worker_run(code, input, options, Utils.clingo_timeout),
            run_prolog: task => Utils.run_prolog(task),
            run_python: (code, input, options) => Utils.run_python(code, input, options),
            api_key: (server) => LLMs.access_api_key(server, Utils.ask),
            expand_short_link: (url) => Utils.remember(`link ${url}`, () => this.expand_if_short_link(url)),
            saved_recipe: (name, url) => this.saved_recipe(name, url),
            // the ingredients of a nested recipe report their errors at this index (no cache)
            run_ingredients: (ingredients, input, progress) => run_ingredients(ingredients, input, {
                apply: (_index, ingredient, models) => this.apply_operation_type(index, ingredient, models),
                take_errors: () => this.take_errors(index),
                hooks: {
                    threw: (_index, _ingredient, error) => this.set_errors_at_index(index, error as string),
                    computed: (_index, _ingredient, output) => progress?.(output),
                },
            }, () => index),
        };
    }

    // the errors of the logic of operations: not those of what is shown, which do not stop the recipe
    private static readonly reported = new Map<number, unknown[]>();
    private static failure: RecipeError | undefined;    // of the last run

    private static take_errors(index: number): unknown[] {
        const errors = this.reported.get(index) ?? [];
        this.reported.delete(index);
        return errors;
    }

    private static readonly timers = new Map<string, { interval: ReturnType<typeof setInterval>, seconds: number }>();

    /** Whether a run of the recipe waits to start, or is in progress. */
    static run_pending = false;

    /** Run the recipe again from ingredient `id` every `seconds`, until it is removed (null: stop). */
    private static rerun_every(id: string, seconds: number | null) {
        const timer = this.timers.get(id);
        if (timer?.seconds === seconds) {
            return;
        }
        clearInterval(timer?.interval);
        this.timers.delete(id);
        if (seconds !== null) {
            const interval = setInterval(() => {
                const index = this.recipe.findIndex(ingredient => ingredient.id === id);
                if (index === -1) {
                    clearInterval(interval);
                    this.timers.delete(id);
                } else if (!this.run_pending) {     // otherwise that run is never done, if it needs more than `seconds`
                    // with its current options: the user may have just changed them
                    this.edit_operation(id, index, this.recipe[index].options);
                }
            }, seconds * 1000);
            this.timers.set(id, { interval, seconds });
        }
    }

    /** Stop receiving the data of ingredient `id` (an alternative to the function returned by `show_in_view`). */
    static hide_view(id: string) {
        this.views.delete(id);
    }

    /**
     * Receive the data that the logic of the operation of ingredient `id` sends to its UI (OperationContext.show).
     * Data sent before (e.g., while the component was loading) is received after the next update of the page.
     * Returns the function to stop receiving it (call it when the component is destroyed).
     */
    static show_in_view(id: string, view: (...data: any[]) => unknown) {
        this.views.set(id, view);
        if (this.pending_views.has(id)) {
            const data = this.pending_views.get(id);
            this.pending_views.delete(id);
            tick().then(async () => {
                if (this.views.get(id) === view) {
                    try {
                        await view(...data);
                    } catch (error) {
                        console.error(`view of ingredient ${id} failed:`, error);
                    }
                }
            });
        }
        return () => {
            if (this.views.get(id) === view) {
                this.views.delete(id);
            }
        };
    }

    static async operation_doc(operation: string, short = false, markdown = false, default_extra_options = false) : Promise<string> {
        let doc = this._operation_doc.get(operation);
        if (doc === undefined && this._operation_types.has(operation)) {
            doc = this.markdown_doc(operation);
            this._operation_doc.set(operation, doc);
            doc.catch(() => this._operation_doc.delete(operation));  // not kept: the next request fetches it again
        }
        doc = await doc;
        const split = Utils.split_with_limit(doc, '§§§§', 2);
        let res = short ? split[0] : split[0] + (split[1] ? '### Details' + split[1] : '');
        if (default_extra_options) {
            res += `\n\n### Default Extra Options\n\n\`\`\`json\n${JSON.stringify(this._operation_default_extra_options.get(this.operation_type_filename(operation)), null, 2)}\n\`\`\``;
        }
        return markdown ? res : await Utils.render_markdown_async(link_examples(res, resolve('/').replace(/\/$/, '')));
    }

    /** The names of the options of an operation, without those of all the ingredients. */
    static operation_options(operation: string): string[] {
        return Object.keys(this._operation_default_extra_options.get(this.operation_type_filename(operation)) ?? {});
    }

    static operation_type_filename(operation: string) : string {
        return operation.replace(/ /g, '');
    }

    static new_uncachable_operation_type(operation: string) {
        this.uncachable_operations_types.add(operation);
    }

    static make_remote_code_operation_name(language: CodeLanguage, prefix: string, name: string) : string {
        return `${REGISTERED_CODE[language].prefix}${prefix}/${name}`;
    }

    static make_remote_recipe_operation_name(name: string) : string {
        return `&r/${name}`;
    }

    private static _add_remote_code_operation(remote: RegisteredCode) {
        const {language, prefix, name, doc} = remote;
        const operation = this.make_remote_code_operation_name(language, prefix, name);
        this._remote_code_operations.set(operation, {...remote});
        this._operation_components.set(this.operation_type_filename(operation), operation);
        this._operation_types.set(operation, this._operation_types.get(REGISTERED_CODE[language].operation));
        this._operation_doc.set(operation, doc);
        this._operation_default_extra_options.set(this.operation_type_filename(operation), Object.fromEntries((remote.options ?? []).map(option => {
            const [name, type, placeholder, value] = Utils.split_with_limit(option, '|', 4);
            return [name, Option(value, placeholder, type)];
        })));

        return operation;
    }

    private static _add_remote_recipe_operation(remote: RegisteredRecipe) {
        const operation = this.make_remote_recipe_operation_name(remote.name);
        this._remote_recipe_operations.set(operation, {...remote});
        this._operation_components.set(this.operation_type_filename(operation), operation);
        this._operation_types.set(operation, this._operation_types.get("Recipe"));
        this._operation_doc.set(operation, remote.doc);
        this._operation_default_extra_options.set(this.operation_type_filename(operation), {
            predicate_mapping: Option(
                (remote.remappable_predicates ?? []).map((pred) => [pred, '']),
                'Mapping for remappable predicates',
                '[predicate_name, predicate_name][]'
            )
        });
        return operation;
    }

    private static _update_registered_code_store() {
        const saved = (wanted: CodeLanguage) => Object.fromEntries(this.remote_code_operations().filter(([, {language}]) => language === wanted));
        settings.registered_javascript = saved('Javascript');
        settings.registered_python = saved('Python');
    }

    private static _update_registered_recipes_store() {
        settings.registered_recipes = Object.fromEntries(this._remote_recipe_operations.entries());
    }

    static async new_remote_code_operation(language: CodeLanguage, prefix: string, url: string) {
        const {code, with_token, error} = await Utils.fetch_registered_code(url, 'ask');
        if (code === undefined) {
            throw error;
        }
        const {name, doc, options} = await Utils.describe_code(language, code);
        const operation = this._add_remote_code_operation({language, prefix, name, url, code, doc, options, with_token});
        this._update_registered_code_store();
        return operation;
    }

    /** Replace the code of a registered operation, also in the open recipe. Its name may change: the result is the new one. */
    static async update_remote_code_operation(operation: string, code: string) {
        const {language, prefix, url, with_token} = this.get_remote_code_operation(operation);
        const {name, doc, options} = await Utils.describe_code(language, code);
        const updated = this.make_remote_code_operation_name(language, prefix, name);
        if (updated !== operation) {
            if (this.is_remote_code_operation(updated)) {
                throw new Error(`its new name is ${updated}, that is the name of another operation`);
            }
            this.unregister_remote_code_operation(operation, false);
        }
        this._add_remote_code_operation({language, prefix, name, url, code, doc, options, with_token});
        this._update_registered_code_store();

        const the_recipe = this.recipe as Ingredient[];
        const index = the_recipe.findIndex(ingredient => ingredient.operation === operation);
        if (index !== -1) {
            this.invalidate_cached_output(index);
            // new ids: the components are created again, with the new options
            recipe.set(the_recipe.map(ingredient => ingredient.operation !== operation ? ingredient :
                {...ingredient, id: uuidv4(), operation: updated, options: {...ingredient.options, code}}));
        }
        forget_history();   // the ingredients there, also removed ones, have the old name and code
        return updated;
    }

    /** What the user decided on the updates of a registered operation. */
    static set_remote_code_operation(operation: string, choice: Pick<RegisteredCode, 'with_token' | 'fixed' | 'skipped'>) {
        if (this.is_remote_code_operation(operation)) {      // not unregistered in the meantime
            this._remote_code_operations.set(operation, {...this.get_remote_code_operation(operation), ...choice});
            this._update_registered_code_store();
        }
    }

    static remote_code_operations() {
        return [...this._remote_code_operations.entries()];
    }

    static async new_remote_recipe_operation(name: string, url: string, remappable_predicates: string[], doc: string) {
        const {code: link, with_token, error} = await Utils.fetch_registered_link(url, 'ask');
        if (link === undefined) {
            throw error;
        }
        const operation = this._add_remote_recipe_operation({name, url, remappable_predicates, doc,
            ...(link !== url && {copies: {[RECIPE_FORMAT_VERSION]: {link}}, with_token})});
        this._update_registered_recipes_store();
        return operation;
    }

    /** What changes in a registered recipe: a copy, or what the user decided on its updates. */
    static set_remote_recipe_operation(operation: string, {link, skipped, ...choice}: {link?: string, skipped?: string} & Pick<RegisteredRecipe, 'with_token' | 'fixed'>) {
        const remote = this.get_remote_recipe_operation(operation);
        if (remote === undefined) {     // unregistered in the meantime
            return;
        }
        const copy = link !== undefined ? {link} : {...this.saved_copy(remote), ...(skipped !== undefined && {skipped})};
        this._remote_recipe_operations.set(operation, {...remote, ...choice,
            ...(copy.link !== undefined && {copies: {...remote.copies, [RECIPE_FORMAT_VERSION]: copy}})});
        this._update_registered_recipes_store();
    }

    /** Replace the copy of a registered recipe, and run it if it is in the open recipe. */
    static update_remote_recipe_operation(operation: string, link: string) {
        decode_recipe_json(link.split('#')[1] ?? '');       // an error if it is not a recipe
        this.set_remote_recipe_operation(operation, {link});
        const index = this.recipe.findIndex(ingredient => ingredient.operation === 'Recipe');    // it can be in another recipe
        if (index !== -1) {
            this.invalidate_cached_output(index);
            recipe.set(this.recipe);
        }
        return operation;
    }

    static remote_recipe_operations() {
        return [...this._remote_recipe_operations.entries()];
    }

    static saved_copy(remote: RegisteredRecipe) {
        return remote.copies?.[RECIPE_FORMAT_VERSION];
    }

    /** The saved copy of a registered recipe, for an ingredient with its name and address; undefined if it is not registered. */
    private static async saved_recipe(name: string, url: string): Promise<string | undefined> {
        const operation = this.make_remote_recipe_operation_name(name);
        const remote = this.get_remote_recipe_operation(operation);
        if (!name || remote?.url !== url) {
            return undefined;
        }
        const copy = this.saved_copy(remote);
        if (copy) {
            return consts.DOMAIN + copy.link;
        }
        // registered when copies were not saved, or by another version of ASP Chef
        const {code: link, with_token, error} = await Utils.fetch_registered_link(url, 'ask');
        if (link === undefined) {
            throw error;
        } else if (link === url) {
            return url;
        }
        this.set_remote_recipe_operation(operation, {link, ...(with_token && {with_token})});
        return consts.DOMAIN + link;
    }

    static unregister_remote_code_operation(operation: string, update_store = true) {
        if (!this.is_remote_code_operation(operation)) {
            throw new Error("Expecting a registered Javascript or Python operation");
        }
        this._remote_code_operations.delete(operation);
        this._operation_components.delete(this.operation_type_filename(operation));
        this._operation_types.delete(operation);

        if (update_store) {
            this._update_registered_code_store();
        }
    }

    static unregister_remote_recipe_operation(operation: string, update_store = true) {
        if (!this.is_remote_recipe_operation(operation)) {
            throw new Error("Expecting a remote Recipe operation");
        }
        this._remote_recipe_operations.delete(operation);
        this._operation_components.delete(this.operation_type_filename(operation));
        this._operation_types.delete(operation);

        if (update_store) {
            this._update_registered_recipes_store();
        }
    }

    static is_remote_code_operation(operation: string) {
        return this._remote_code_operations.has(operation);
    }

    static is_remote_recipe_operation(operation: string) {
        return this._remote_recipe_operations.has(operation);
    }

    static get_remote_code_operation(operation: string) {
        return this._remote_code_operations.get(operation);
    }

    static get_remote_recipe_operation(operation: string) {
        return this._remote_recipe_operations.get(operation);
    }

    static common_default_options() {
        return {
            stop: false,
            apply: true,
            show: true,
            readonly: false,
            hide_header: false,
        };
    }

    /** The recipe as in the part of a link after `#`. */
    private static encode(input: string, {
        name = '',
        encode_input = false,
        decode_output = false,
        show_help = true,
        show_operations = true,
        input_place = 'side' as Place,
        output_place = 'side' as Place,
        input_after = undefined as string | undefined,
        output_after = undefined as string | undefined,
        show_ingredient_details = true,
        readonly_ingredients = false,
        show_ingredient_headers = true,
        pause_baking = false,
        page_colors = 'light' as PageColors,
    } = {}) {
        // after which ingredient, from 1 (0: none)
        const number_of = (id: string | undefined) => this.recipe.findIndex(ingredient => ingredient.id === id) + 1;
        const json = {
            ...(name && {name}),
            input: encode_input ? input : input.split(consts.SYMBOLS.MODELS_SEPARATOR),
            encode_input,
            decode_output,
            show_help,
            show_operations,
            ...encode_places(input_place, output_place),
            ...(number_of(input_after) && {input_after: number_of(input_after)}),
            ...(number_of(output_after) && {output_after: number_of(output_after)}),
            show_ingredient_details,
            readonly_ingredients,
            show_ingredient_headers,
            pause_baking,
            ...(page_colors !== 'light' && {page_colors}),
            recipe: this.recipe,
        };
        return encode_recipe_json(json).slice(0, -1) + '%21';
    }

    static serialize(...args: Parameters<typeof this.encode>) {
        this.last_serialization = this.encode(...args);
        return this.last_serialization;
    }

    /** A link to the recipe shown in another way: the current link (and what the user sees) does not change. */
    static link_with_view(view: Partial<View>) {
        const res = new URL(location.toString());
        res.hash = this.encode(ui.recipe_input, {
            name: ui.recipe_name,
            encode_input: ui.encode_input,
            decode_output: ui.decode_output,
            pause_baking: ui.pause_baking,
            input_after: ui.input_after,
            output_after: ui.output_after,
            page_colors: ui.page_colors,
            ...view,
        });
        return res.toString();
    }

    static deserialize(serialized_data: string) {
        if (serialized_data === this.last_serialization) {
            return null;
        }
        serialized_data = decodeURI(serialized_data);
        if (!serialized_data.endsWith('!')) {
            throw Error('Cannot deserialize. Incomplete string. Must terminate with a bang!');
        }
        const json = decode_recipe_json(serialized_data);  // also migrates old recipes
        // nothing changes if the link is broken (the lines above throw)
        this.last_serialization = serialized_data;
        const ingredients = this.with_unique_ids(json.recipe);
        Utils.python_terminate(true);   // it could still have code of the recipe before, that would see the data of this one
        recipe.set(ingredients);
        forget_history();   // it was of another recipe
        const {input_after, output_after} = json as {[key: string]: unknown};
        const id_after = (value: unknown) => ingredients[(decode_after(value, ingredients.length) ?? 0) - 1]?.id;
        return {
            name: typeof json.name === 'string' ? json.name.slice(0, 100) : '',
            input: input_of(json),
            encode_input: Boolean(json.encode_input),
            decode_output: Boolean(json.decode_output),
            show_help: json.show_help !== false,
            show_operations: json.show_operations !== false,
            ...decode_places(json),
            input_after: id_after(input_after),
            output_after: id_after(output_after),
            show_ingredient_details: json.show_ingredient_details !== false,
            readonly_ingredients: Boolean(json.readonly_ingredients),
            show_ingredient_headers: json.show_ingredient_headers !== false,
            pause_baking: Boolean(json.pause_baking),
            page_colors: decode_page_colors((json as {[key: string]: unknown}).page_colors),
        };
    }

    /** Links written by other tools can miss the ids or repeat them: the page needs a different id for each ingredient. */
    private static with_unique_ids(ingredients: Ingredient[]): Ingredient[] {
        const ids = new Set<string>();
        return ingredients.map(ingredient => {
            const id = ingredient.id && !ids.has(ingredient.id) ? ingredient.id : uuidv4();
            ids.add(id);
            return {...ingredient, id};
        });
    }

    static async expand_if_short_link(recipe_url: string, include_domain = true) : Promise<string> {
        return expand_short_link(recipe_url, {
            fetch: (url, init) => fetch(url, init),     // not just `fetch`: browsers refuse it as a method of this object
            ask_github_token: (url, limit_reached) => Utils.ask_github_token(url, limit_reached),
        }, include_domain ? consts.DOMAIN : '');
    }

    static async shorten_link(recipe_url: string) : Promise<string> {
        if (settings.github_api_token === '') {
            throw new Error("Missing GitHub API Token")
        }
        const username = settings.github_username || consts.SHORT_LINKS_DEFAULT_USERNAME;
        const repository = settings.github_repository || consts.SHORT_LINKS_DEFAULT_REPOSITORY;
        const path = settings.github_path || uuidv4();
        const url = `${consts.GITHUB_API_DOMAIN}/repos/${username}/${repository}/contents/${path}.url`;
        const headers = {
            "Authorization": `Bearer ${settings.github_api_token}`,
        };

        let response = await fetch(url, {
            headers,
            cache: "no-store",
        });
        const body = {
                    message: 'short link',
                    committer: {
                        name: 'ASP Chef',
                        email: 'asp-chef@example.com'
                    },
                    content: Base64.encode(recipe_url),
                    sha: response.status === 200 ? (await response.json()).sha : undefined,
                };
        response = await fetch(url, {
            method: "PUT",
            headers,
            body: JSON.stringify(body),
        });
        if (response.status !== 200 && response.status !== 201) {
            throw new Error("Failed to write on GitHub")
        }
        Utils.forget_downloads();   // a Recipe ingredient may use the link

        const hash = username === consts.SHORT_LINKS_DEFAULT_USERNAME && repository === consts.SHORT_LINKS_DEFAULT_REPOSITORY ? "" : `#${username}/${repository}`;
        return `${consts.DOMAIN}/s/${path}${hash}`;
    }

        static ingredients_to_json_string(start: number, how_many = 0) {
        return JSON.stringify(this.recipe.slice(start, how_many === 0 ? undefined : start + how_many));
    }

        static async ingredients_to_yaml(start: number, how_many = 0, change: (options: any) => any = options => options) {
        const { dump } = await import('js-yaml');  // loaded on use
                const map_fun = (ingredient: Ingredient) => {
                        const options = structuredClone(ingredient.options);
                        delete options['stop'];
                        delete options['on_error'];
                        delete options['apply'];
                        delete options['show'];
                        delete options['readonly'];
                        delete options['hide_header'];
                        return {
                                operation: ingredient.operation,
                                options: change(options),
                        };
                };
        return dump(this.recipe.slice(start, how_many === 0 ? undefined : start + how_many).map(map_fun), {
                    indent: 2,
                    lineWidth: -1, // Don't wrap lines
                    quoteStyle: 'double'
                });
    }

    static serialize_ingredients(start: number, how_many = 0) {
        const json = {
            recipe: this.recipe.slice(start, how_many === 0 ? undefined : start + how_many),
        };
        return encode_recipe_json(json).slice(0, -1) + '%21';
    }

    static extract_recipe_from_serialization(serialized_data: string) {
        return decode_recipe_json(serialized_data).recipe;
    }

    static get number_of_operations() {
        return this._operation_types.size;
    }

    static get number_of_ingredients() {
        return this.recipe.length;
    }

    /** Whether the ingredient at `index` has this id (those of a nested recipe are not in the recipe). */
    static is_ingredient(id: string, index: number) {
        return id !== undefined && this.recipe[index]?.id === id;
    }

    static id_of_ingredient(index: number) {
        return this.recipe[index].id;
    }

    /** Where the errors of the ingredient are, if they are in the text of ingredients or in the input. */
    static places_of_error(error: unknown): ErrorPlace[] {
        return error instanceof ClingoFailure ? error.places : [];
    }

    /** The warnings of clingo on the ingredient at `index`, until it runs again: each one once, also if there are many models. */
    static add_warnings(index: number, warnings: ClingoFailure[]) {
        const shown = ui.warnings_at_index[index] ?? [];
        const messages = new Set(shown.map(warning => warning.message));
        const added = warnings.map(warning => explained(warning, () => sources_of(this.recipe, index, ui.recipe_input)))
            .filter(({message}) => !messages.has(message) && messages.add(message));
        if (added.length > 0) {
            ui.warnings_at_index[index] = [...shown, ...added];
        }
    }

    static set_errors_at_index(index: number, errors: string, result: object[] = null) {
        ui.errors_at_index[index] = explained(errors, () => sources_of(this.recipe, index, ui.recipe_input));
        if (result !== null) {
            result.push([{str: String(errors)}]);   // text, as every atom (it can be an Error)
        }
    }

    static store(id: string, models: Model[], index: number) {
        this.stores.set(id, {models, owner: this.recipe[index]?.id ?? id});
    }

    /** The models of a Store, for the ingredient at `index`: never those left by a previous run. */
    static restore(id: string, index: number): Model[] {
        const stored = this.stores.get(id);
        const problem = restore_problem(this.recipe, index, id, stored?.owner);
        if (problem !== undefined || stored === undefined) {
            throw new Error(problem ?? "The models are not stored yet.");
        }
        return stored.models;
    }

    static async abort() {
        this.aborted = true;
        await Utils.clingo_terminate();
        await Utils.worker_terminate();
        Utils.prolog_terminate();
        Utils.python_terminate();
    }

    /** The recipe (or its input) changed from `index` on: outputs are computed again, also those of the current run. */
    static invalidate_cached_output(index: number) {
        this.stale_from = Math.min(this.stale_from, index);
        this.clear_cached_output(index);
    }

    private static clear_cached_output(index: number) {
        if (this.failure !== undefined && index <= this.failure.index) {
            this.failure = undefined;
        }
        while (index < this.cached_output.length) {
            this.set_errors_at_index(index, undefined);
            ui.warnings_at_index[index] = undefined;
            ui.outputs[index] = undefined;
            this.cached_output[index++] = undefined;
        }
    }

    /** The output of the ingredient at `index` (-1 for the input) in the last run: it changes with `ui.outputs[index]`. */
    static models_after(index: number): Model[] {
        return index === -1 ? this.input_models : this.cached_output[index] ?? [];
    }

    private static last_ids = new Set<string>();     // the ingredients of the last run

    /** The models that reached the ingredient `id` in the last run; none if it is not in this recipe (e.g., in a nested one). */
    static models_before(id: string): Model[] {
        const index = this.recipe.findIndex(ingredient => ingredient.id === id);
        return index === -1 ? [] : this.models_after(index - 1);
    }

    static async process(input: string, encode_input: boolean): Promise<Model[]> {
        this.aborted = false;
        this.stale_from = Infinity;
        ui.input_error = undefined;
        ui.stopped_at = undefined;
        Utils.reset_config();
        Utils.prolog_terminate();       // a worker of another recipe could look at the data of this one
        const ids = new Set(this.recipe.map(ingredient => ingredient.id));
        // the same for Python, that is slow to start: only if it is another recipe
        Utils.python_terminate(![...this.last_ids].some(id => ids.has(id)));
        this.last_ids = ids;
        for (const id of [...this.pending_views.keys()].filter(id => !ids.has(id))) {
            this.pending_views.delete(id);  // removed ingredients
        }
        ui.processing_index = -1;
        for (const id of [...this.durations.keys()].filter(id => !ids.has(id))) {
            this.durations.delete(id);
        }
        let start = 0;
        try {
            return await run_recipe(this.recipe, input, encode_input, {
                clingo: Utils,
                apply: (index, ingredient, models) => {
                    if (index === 0) {
                        this.input_models = models;
                    }
                    return this.apply_operation_type(index, ingredient, models);
                },
                take_errors: (index) => this.take_errors(index),
                hooks: {
                    aborted: () => this.aborted,
                    starting: (index) => { ui.processing_index = index; },
                    cached_output: (index, ingredient) => this.uncachable_operations_types.has(ingredient.operation) ?
                        undefined : this.cached_output[index],
                    cached_failure: (index) => this.failure?.index === index &&
                        !this.uncachable_operations_types.has(this.recipe[index].operation) ? this.failure : undefined,
                    threw: (index, _ingredient, error) => this.set_errors_at_index(index, error as string),
                    failed: (error) => {
                        this.durations.set(this.recipe[error.index].id, performance.now() - start);
                        this.clear_cached_output(error.index + 1);      // of ingredients that are not run now
                        if (error.index < this.stale_from) {
                            this.failure = error;
                        }
                    },
                    computing: (index, ingredient) => {
                        start = performance.now();
                        this.durations.set(ingredient.id, Infinity);
                        this.set_errors_at_index(index, undefined);
                        ui.warnings_at_index[index] = undefined;
                        if (ingredient.options.apply) {
                            this.cached_output[index + 1] = undefined;
                            ui.outputs[index + 1] = undefined;
                        }
                    },
                    computed: (index, ingredient, output) => {
                        if (this.aborted) {
                            return;     // it was stopped: its output is an error, or partial
                        }
                        this.durations.set(ingredient.id, performance.now() - start);
                        if (index < this.stale_from) {
                            this.cached_output[index] = output;
                            ui.outputs[index] = {models: output.length};
                        }
                    },
                },
            });
        } catch (error) {
            const failure = error instanceof RecipeError ? error : new RecipeError('Input', error);
            const shown = explained(failure.cause, () => sources_of(this.recipe, failure.index ?? -1, input));
            if (failure.index === undefined) {
                ui.input_error = shown;
            } else {
                ui.stopped_at = failure.index;
            }
            return stopped_output(failure, shown);
        } finally {
            ui.processing_index = this.recipe.length;
        }
    }

    static async apply_operation_type(index: number, ingredient: Ingredient, input: Model[]) {
        if (this._operation_types.has(ingredient.operation)) {
            return await this._operation_types.get(ingredient.operation)(input, ingredient.options, index, ingredient.id);
        }
        if (this._operation_types.has(`@deprecated/${ingredient.operation}`)) {
            return await this._operation_types.get(`@deprecated/${ingredient.operation}`)(input, ingredient.options, index, ingredient.id);
        }
        throw Error('Unknown operation: ' + ingredient.operation);
    }

    static get_defaults(options: DefaultExtraOptions) {
        return get_defaults(options);
    }

    /** The schema of the extra options of an operation (an empty object for unknown operations). */
    static operation_default_extra_options(operation: string) {
        return this._operation_default_extra_options.get(this.operation_type_filename(operation)) || {};
    }

    static operation_default_options(operation: string) {
        const extraSchema = this._operation_default_extra_options.get(this.operation_type_filename(operation)) || {};
        return {
            ...this.common_default_options(),
            ...this.get_defaults(extraSchema),
        };
    }

    static async add_operation(operation: string, options: Ingredient['options'], index: number = undefined) {
        remember_operation(operation);
        if (this.is_remote_recipe_operation(operation)) {
            const {name, url, doc, remappable_predicates} = Recipe.get_remote_recipe_operation(operation);
            options = {
                ...options,
                name, url, doc,
                predicate_mapping: (remappable_predicates || []).map((pred) => [pred, '']),
                locked: true,
            };
            operation = "Recipe";
        }

        const ingredient: Ingredient = {
            id: uuidv4(),
            operation,
            options: JSON.parse(JSON.stringify(options)),
        };
        const the_recipe = this.recipe as Ingredient[];
        const interceptor_index = the_recipe.findIndex(ingredient => ingredient.operation === INTERCEPTOR);
        if (index === undefined) {
            index = operation !== INTERCEPTOR ? interceptor_index : -1;
        }
        if (operation === RESTORE && !ingredient.options.store) {
            ingredient.options.store = the_recipe[store_above(the_recipe, index === -1 ? the_recipe.length : index)]?.id ?? '';
        }
        if (index === -1) {
            index = this.number_of_ingredients;
            the_recipe.push(ingredient);
        } else {
            this.invalidate_cached_output(index);
            the_recipe.splice(index, 0, ingredient);
        }
        if (operation === INTERCEPTOR) {
            if (interceptor_index !== -1) {
                this.invalidate_cached_output(interceptor_index);
                // the previous interceptor is removed: if the recipe stops there, it still does
                const previous = the_recipe.findIndex((ingredient, _index) => ingredient.operation === INTERCEPTOR && _index !== index);
                if (the_recipe[previous].options.stop && previous > 0) {
                    the_recipe[previous - 1].options = {...the_recipe[previous - 1].options, stop: true};
                }
            }
            recipe.set(the_recipe.filter((ingredient, _index) => ingredient.operation !== INTERCEPTOR || _index === index));
        } else {
            recipe.set(the_recipe);
        }
        selection.last = ingredient.id;
        return ingredient.id;
    }

    static edit_operation(id: string, index: number, options: Ingredient['options']) {
        this.invalidate_cached_output(index);
        // a plain copy: operations edit a reactive view of their options (see reactive_options), which must not
        // reach the recipe (it is sent to web workers); the new object also gets a new view
        options = snapshot(options);
        const the_recipe = this.recipe as Ingredient[];
        if (the_recipe[index] && the_recipe[index].id === id) {
            the_recipe[index].options = options;
        } else {
            const the_index = the_recipe.findIndex(ingredient => ingredient.id === id)
            if (the_index === -1) {
                return false;
            }
            the_recipe[the_index].options = options;
        }
        recipe.set(the_recipe);
        return true;
    }

    /** Another operation in the place of an ingredient, with the options that every ingredient has (e.g., skipped). */
    static replace_operation(index: number, operation: string, options: Ingredient['options']) {
        this.invalidate_cached_output(index);
        const the_recipe = this.recipe as Ingredient[];
        const {stop, apply, show, readonly, hide_header, on_error} = the_recipe[index].options;
        remember_operation(operation);
        the_recipe[index].operation = operation;
        the_recipe[index].options = snapshot({...options, stop, apply, show, readonly, hide_header, ...(on_error === undefined ? {} : {on_error})});
        recipe.set(the_recipe);
    }

    static fix_operation(id: string, index: number, operation: string) {
        this.invalidate_cached_output(index);
        const the_recipe = this.recipe;
        if (the_recipe[index].id === id) {
            the_recipe[index].operation = operation;
        } else {
            const the_index = the_recipe.findIndex(ingredient => ingredient.id === id)
            if (the_index !== -1) {
                the_recipe[the_index].operation = operation;
            }
        }
        recipe.set(the_recipe);
    }

    static async process_input(input: string, encode: boolean) {
        return process_input(Utils, input, encode);
    }

    static swap_operations(index_1: number, index_2: number) {
        this.invalidate_cached_output(Math.min(index_1, index_2));
        const the_recipe = this.recipe;
        const tmp = the_recipe[index_1];
        the_recipe[index_1] = the_recipe[index_2];
        the_recipe[index_2] = tmp;
        recipe.set(the_recipe);
    }

    static move_operation(from: number, to: number) {
        this.invalidate_cached_output(Math.min(from, to));
        const the_recipe = this.recipe;
        the_recipe.splice(to, 0, ...the_recipe.splice(from, 1));
        recipe.set(the_recipe);
    }

    static as_url() {
        const res = new URL(location.toString());
        res.hash = this.last_serialization || '';
        return res.toString();
    }

    static remove_all_operations() {
        this.invalidate_cached_output(0);
        recipe.set([]);
    }

    static remove_all_except(index: number) {
        this.invalidate_cached_output(0);
        recipe.set([this.recipe[index]]);
    }

    static toggle_encode_input() {
        ui.encode_input = !ui.encode_input;
    }

    static toggle_decode_output() {
        ui.decode_output = !ui.decode_output;
    }

    static set_encode_input(value: boolean) {
        ui.encode_input = value;
    }

    static set_decode_output(value: boolean) {
        ui.decode_output = value;
    }

    static get is_encode_input(): boolean {
        return ui.encode_input;
    }

    static get is_decode_output(): boolean {
        return ui.decode_output;
    }

    static remove_operation(index: number) {
        this.invalidate_cached_output(index);
        recipe.set(this.recipe.filter((value, the_index) => index !== the_index));
    }

    /** Undoes the last changes of the recipe, or does them again: see history.svelte.ts. */
    static undo(again = false, how_many = 1) {
        let changed: string | undefined, done = 0;
        const left = () => (again ? recipe_history.redo : recipe_history.undo).length;
        do {
            changed = go_back(index => this.invalidate_cached_output(index), again);
            done++;
        } while (done < how_many && left() > 0);
        if (done > 1) {
            recipe_history.notice = `${again ? 'Done again' : 'Undone'}: ${done} changes`;
        }
        if (changed === 'input') {
            void show_part('input');
        } else if (changed !== undefined) {
            void show_changed(changed);
        }
    }

    static remove_operations(index: number, how_many = 0) {
        this.invalidate_cached_output(index);
        recipe.set(this.recipe.filter((value, ingredient_index) => ingredient_index < index  || (how_many !== 0 && ingredient_index >= index + how_many)));
    }

    // for many consecutive ingredients, from `first` to `last` (see selected.ts): each change has its undo

    private static change_many(first: number, last: number, what: string, change: (the_recipe: Ingredient[]) => Ingredient[], from = first) {
        const how_many = (this.recipe as Ingredient[]).slice(first, last + 1).filter(is_ingredient).length;
        end_step();
        this.invalidate_cached_output(from);
        recipe.set(change(this.recipe));
        if (how_many > 1) {
            name_step(`${what} ${how_many} ingredients`);
        }
    }

    static move_many(first: number, last: number, to: number) {
        this.change_many(first, last, 'moved', the_recipe => moved(the_recipe, first, last, to), Math.min(first, to));
    }

    static remove_many(first: number, last: number, what = 'removed') {
        this.change_many(first, last, what, the_recipe => removed(the_recipe, first, last));
    }

    /** They are used again if all of them are skipped. */
    static skip_many(first: number, last: number) {
        const what = all_skipped(this.recipe, first, last) ? 'stopped skipping' : 'skipped';
        this.change_many(first, last, what, the_recipe => skipped(the_recipe, first, last));
    }

    static duplicate_many(first: number, last: number) {
        this.change_many(first, last, 'duplicated', the_recipe => duplicated(the_recipe, first, last, uuidv4));
    }

    /** Others are added at `index`: how many. */
    static paste(index: number, ingredients: Ingredient[]): number {
        const length = this.recipe.length;
        end_step();
        this.invalidate_cached_output(index);
        recipe.set(pasted(this.recipe, index, ingredients, uuidv4));
        const added = this.recipe.length - length;
        if (added > 1) {
            name_step(`pasted ${added} ingredients`);
        }
        return added;
    }

    /** The ingredients in an ingredient Recipe, and its index. With an error, if there are none. */
    private static async inside_of(id: string): Promise<{index: number, inside: Ingredient[]}> {
        const find = () => (this.recipe as Ingredient[]).findIndex(ingredient => ingredient.id === id);
        const {name, url} = (this.recipe[find()] as Ingredient).options as {name: string, url: string};
        const link = url && (await this.saved_recipe(name, url) ?? await this.expand_if_short_link(url));
        const inside = link ? this.extract_recipe_from_serialization(link.split('#')[1] ?? '').filter(is_ingredient) : [];
        if (inside.length === 0) {
            throw new Error('It has no ingredients.');
        }
        const index = find();
        if (index === -1 || (this.recipe[index] as Ingredient).options.url !== url) {
            throw new Error('It has changed in the meantime.');
        }
        return {index, inside};
    }

    private static open_group(what: string, {index, inside}: {index: number, inside: Ingredient[]}, change: typeof ungrouped) {
        end_step();
        this.invalidate_cached_output(index);
        recipe.set(change(this.recipe, index, inside, uuidv4));
        name_step(`${what} ${inside.length} ingredient${inside.length === 1 ? '' : 's'}`);
    }

    /** The ingredients of an ingredient Recipe take its place: how many. With an error, if they would not do the same. */
    static async ungroup(id: string): Promise<number> {
        if (renames((this.recipe as Ingredient[]).find(ingredient => ingredient.id === id))) {
            throw new Error('It renames predicates of its input: remove its predicate mapping first.');
        }
        const group = await this.inside_of(id), how_many = group.inside.length;
        const [input_here, output_here] = [ui.input_after === id, ui.output_after === id];
        this.open_group('ungrouped', group, ungrouped);
        const last = this.recipe[group.index + how_many - 1].id;     // the panels that were after it
        if (input_here) {
            ui.input_after = last;
        }
        if (output_here) {
            ui.output_after = last;
        }
        return how_many;
    }

    /** The ingredients of an ingredient Recipe are added below it, and it is skipped: how many. */
    static async explode(id: string): Promise<number> {
        const group = await this.inside_of(id);
        this.open_group('exploded', group, exploded);
        if (renames(this.recipe[group.index])) {
            Utils.snackbar("The ingredients do not have the predicate mapping of the Recipe: their results can be others", {color: 'warning'});
        }
        return group.inside.length;
    }

    /** An ingredient Recipe with this link. */
    static nested_recipe(url: string, id: string = uuidv4()): Ingredient {
        return {id, operation: 'Recipe', options: {...this.common_default_options(), name: '', url, locked: false, predicate_mapping: []}};
    }

    /** An ingredient Recipe takes their place. */
    static group_many(first: number, last: number) {
        const before = this.recipe as Ingredient[], id = uuidv4();
        const inside = new Set(before.slice(first, last + 1).filter(is_ingredient).map(ingredient => ingredient.id));
        const [input_inside, output_inside] = [inside.has(ui.input_after), inside.has(ui.output_after)];
        const restores = restores_outside(before, first, last);
        const group = this.nested_recipe('', id);
        this.change_many(first, last, 'grouped', the_recipe => grouped(the_recipe, first, last, group, link_of));
        // the panels that were after one of them
        if (input_inside) {
            ui.input_after = id;
        }
        if (output_inside) {
            ui.output_after = id;
        }
        if (restores.length > 0) {
            const fewer = before.length - this.recipe.length;
            const names = restores.map(index => `#${index + 1 - (index > last ? fewer : 0)}`).join(', ');
            Utils.snackbar(`The models of a Store in the group are used outside, by Restore in ${names}: keep the group above.`, {color: 'warning'});
        }
    }

    static duplicate_operation(index: number) {
        this.invalidate_cached_output(index + 1);
        const the_recipe = this.recipe;
        const copy = JSON.parse(JSON.stringify(the_recipe[index]));
        copy.id = uuidv4();
        the_recipe.splice(index, 0, copy);
        recipe.set(the_recipe);
    }

    static toggle_stop_at_operation(index: number) {
        this.invalidate_cached_output(index);
        this._toggle_common_option(index, 'stop');
    }

    /** The recipe stops after `to` instead of after `from` (ids), if it stops there: e.g., `to` was added above that line. */
    static move_stop(from: string, to: string) {
        const the_recipe = this.recipe as Ingredient[];
        const [index, other] = [from, to].map(id => the_recipe.findIndex(ingredient => ingredient.id === id));
        if (index === -1 || other === -1 || !the_recipe[index].options.stop) {
            return;
        }
        this.invalidate_cached_output(Math.min(index, other));
        the_recipe[index].options = {...the_recipe[index].options, stop: false};
        the_recipe[other].options = {...the_recipe[other].options, stop: true};
        recipe.set(the_recipe);
    }

    /** Whether an error of the ingredient stops the recipe. The option is there only if it does not: links are shorter. */
    static toggle_continue_on_error(index: number) {
        this.invalidate_cached_output(index);
        const the_recipe = this.recipe as Ingredient[];
        const {on_error, ...options} = the_recipe[index].options;
        the_recipe[index].options = on_error === 'continue' ? options : {...options, on_error: 'continue'};
        recipe.set(the_recipe);
    }

    static toggle_apply_operation(index: number) {
        this.invalidate_cached_output(index);
        this._toggle_common_option(index, 'apply');
    }

    static toggle_show_operation(index: number) {
        this._toggle_common_option(index, 'show');
    }

    static toggle_readonly_operation(index: number) {
        this._toggle_common_option(index, 'readonly');
    }

    static toggle_hide_header_operation(index: number) {
        this._toggle_common_option(index, 'hide_header');
    }

    private static _toggle_common_option(index: number, option: string) {
        const the_recipe = this.recipe;
        const options = the_recipe[index].options;
        // replace options rather than mutating them: components in runes mode don't react to in-place mutations
        // of plain objects received as props
        the_recipe[index].options = {...options, [option]: !options[option]};
        recipe.set(the_recipe);
    }

    static get number_of_hidden_headers() {
        return this.recipe.filter(ingredient => ingredient.options.hide_header).length;
    }
}

if (import.meta.hot) {
    import.meta.hot.accept();
}

Utils.clingo_warn = (index, warnings) => Recipe.add_warnings(index, warnings);
