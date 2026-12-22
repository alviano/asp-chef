/*
 * A context for unit tests of the logic of operations: it records what the logic shows and reports.
 */
import type {Clingo, OperationContext} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";

export interface TestContext extends OperationContext {
    shown: unknown[];
    errors: unknown[];
}

const no_clingo: Clingo = {
    search_model: async () => { throw new Error('clingo is not available in this test'); },
    search_models: async () => { throw new Error('clingo is not available in this test'); },
};

export function test_context(overrides: Partial<OperationContext> = {}): TestContext {
    const shown: unknown[] = [];
    const errors: unknown[] = [];
    return {
        index: 0,
        id: 'test-ingredient',
        show: async (data) => { shown.push(data); },
        error: (error, result = null) => {
            errors.push(error);
            result?.push([{str: String(error)}]);
        },
        clingo: no_clingo,
        fetch: async () => { throw new Error('the network is not available in this test'); },
        ...overrides,
        shown,
        errors,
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
