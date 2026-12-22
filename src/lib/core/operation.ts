/*
 * The contract between the pipeline and the logic of an operation (`Name.logic.ts` next to `Name.svelte`).
 *
 * The logic of an operation must not import Svelte components, `$lib/recipe`, `$lib/utils` or `$lib/state.svelte`:
 * whatever it needs from the environment (clingo, the network, the UI of the operation) comes from the context, so
 * that it can run in unit tests and, later, outside the browser.
 */
import type { Model } from '$lib/core/atoms';

export interface DefaultExtraOption {
    default: any;
    description: string;
    type: string;
}

/** Default options of an operation; groups of options can be nested (e.g., `at_terms` in IntrospectionTerms). */
export type DefaultExtraOptions = { [key: string]: DefaultExtraOption | DefaultExtraOptions };

export function Option(default_value: any, description: string, type: string) {
    return {
        default: default_value,
        description,
        type,
    } as DefaultExtraOption;
}

/** The default values of options (nested groups of options give nested objects). */
export function get_defaults(options: DefaultExtraOptions): any {
    return Object.fromEntries(
        Object.entries(options).map(([key, value]: [string, any]) => {
            if (value && typeof value === 'object' && value.default === undefined) {
                return [key, get_defaults(value)];
            }
            return [key, (value && typeof value === 'object' && 'default' in value) ? value.default : value];
        })
    );
}

/** Clingo, as offered to operations (models are lists of atoms as strings, to be parsed with `parse_atoms`). */
export interface Clingo {
    search_model(program: string): Promise<string[]>;
    search_models(program: string, number: number, raises: boolean, include_lua_chef_lib?: boolean): Promise<string[][]>;
}

export interface OperationContext {
    /** Position of the ingredient in the recipe. */
    index: number;
    /** Identifier of the ingredient (the UI of the operation is registered under this id). */
    id: string;
    /**
     * Send data to the UI of the ingredient, if it is shown (e.g., the predicates in input, for the user to select).
     * Nothing happens if there is no UI (e.g., headless mode).
     */
    show(data: unknown): Promise<void>;
    /** Report an error for the ingredient; if `result` is given, the error is also added to it as a model. */
    error(error: unknown, result?: Model[] | null): void;
    clingo: Clingo;
    /** `fetch` with the cache policy of the recipe. */
    fetch(url: string, init?: RequestInit): Promise<Response>;
}

/** What a `Name.logic.ts` module exports. */
export interface OperationLogic {
    operation: string;
    default_extra_options: DefaultExtraOptions;
    apply(input: Model[], options: any, context: OperationContext): Promise<Model[]>;
}
