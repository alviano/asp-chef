// @vitest-environment node
// Recipes run in Node: real logic modules, real clingo (no browser).
import { beforeAll, describe, expect, it } from 'vitest';
import { Base64 } from 'js-base64';
import { get_defaults } from '$lib/core/operation';
import { compress, decode_recipe_hash, type Ingredient, type RecipeData } from '$lib/core/recipe_format';
import { format_decoded_models, format_models } from '$lib/core/pipeline';
import { type LoadedOperations, load_operations, node_clingo_run, run_recipe_in_node } from '$lib/node/runner';
import type { ClingoRun } from '$lib/core/clingo';

let loaded: LoadedOperations;
let clingo_run: ClingoRun;

beforeAll(async () => {
    [loaded, clingo_run] = await Promise.all([load_operations(), node_clingo_run()]);
}, 60000);

function ingredient(operation: string, options: Record<string, unknown> = {}): Ingredient {
    const logic = loaded.operations.get(operation);
    if (logic === undefined) {
        throw new Error(`${operation}: ${loaded.unavailable.get(operation.replace(/ /g, ''))}`);
    }
    return {
        id: `${operation}-id`,
        operation,
        options: {stop: false, apply: true, show: true, readonly: false, hide_header: false,
            ...get_defaults(logic.default_extra_options), ...options},
    };
}

function run(recipe: Ingredient[], input = '', encode_input = false) {
    const data: RecipeData = {recipe, input, encode_input, decode_output: false};
    return run_recipe_in_node(data, {clingo_run, operations: loaded.operations});
}

describe('Node runner', () => {
    it('loads the logic of the operations', () => {
        expect(loaded.operations.size).toBeGreaterThan(100);
        expect(loaded.operations.has('Search Models')).toBe(true);
    });

    it('runs clingo', async () => {
        const report = await run([ingredient('Search Models', {rules: '{b; c}.\n:- not b, not c.', number: 0, raises: false})], 'a.');
        expect(report.errors).toEqual([]);
        expect(format_models(report.output).split('\n§\n').sort()).toEqual(['a.\nb.', 'a.\nb.\nc.', 'a.\nc.']);
    });

    it('applies the ingredients in order, skips the ones not applied, stops at stop', async () => {
        const report = await run([
            ingredient('Search Models', {rules: 'b :- a.'}),
            ingredient('Search Models', {rules: 'c :- b.', apply: false}),
            ingredient('Select Predicates', {predicates: ['b'], stop: true}),
            ingredient('Search Models', {rules: 'd.'}),
        ], 'a.');
        expect(format_models(report.output)).toBe('b.');
    });

    it('expands Mustache queries', async () => {
        const report = await run([
            ingredient('Expand Mustache Queries'),
        ], `__base64__("${Base64.encode('Hi {{= (X,) : person(X) }}!')}"). person(alice).`);
        expect(report.errors).toEqual([]);
        expect(format_decoded_models(report.output)).toContain('Hi alice!');
    });

    it('reports errors of ingredients, and goes on', async () => {
        const report = await run([ingredient('Search Models', {rules: 'syntax error'})], 'a.');
        expect(report.errors.length).toBe(1);
        expect(report.errors[0]).toMatch(/^#1\. Search Models: /);
    });

    it('fails on unknown operations', async () => {
        await expect(run([{id: 'x', operation: 'No Such Operation', options: {apply: true}}])).rejects
            .toThrow('Unknown operation: No Such Operation');
    });

    it('runs a recipe from a link', async () => {
        const hash = '#' + compress({
            input: ['a.'],
            recipe: [ingredient('Search Models', {rules: 'b :- a.'})],
        }) + '!';
        const data = decode_recipe_hash(hash);
        expect(data.input).toBe('a.');
        const report = await run_recipe_in_node(data, {clingo_run, operations: loaded.operations});
        expect(format_models(report.output)).toBe('a.\nb.');
    });
});
