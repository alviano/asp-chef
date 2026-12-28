// Stands in for tests/utils.ts when the browser tests run in Node (vitest.recipes.config.ts).
// The methods of TestRecipe have the same names and arguments: each one adds an ingredient with the options that the
// browser test sets through the UI; `output` runs the recipe with the Node runner and compares the text of the output,
// as shown in the output panel (and by /headless).
import { expect } from 'vitest';
import { get_defaults } from '$lib/core/operation';
import { decode_recipe_hash, type Ingredient } from '$lib/core/recipe_format';
import { format_decoded_models, format_models } from '$lib/core/pipeline';
import { type LoadedOperations, load_operations, node_clingo_run, run_recipe_in_node } from '$lib/node/runner';
import type { ClingoRun } from '$lib/core/clingo';
import type { Model } from '$lib/core/atoms';
import { Base64 } from 'js-base64';

let environment: Promise<[LoadedOperations, ClingoRun]> | undefined;

function load_environment() {
    environment ??= Promise.all([load_operations(), node_clingo_run()]);
    return environment;
}

/** What a browser test gets back from adding an ingredient: only what the tests read from it (the id of Store). */
function ingredient_handle(id: string) {
    return {
        getByTestId: () => ({ inputValue: async () => id }),
    };
}

/** Numbers typed in a field are numbers; a predicate name stays a string. */
function number_or_string(value: string | number) {
    return typeof value === 'string' && value.trim() !== '' && !isNaN(Number(value)) ? Number(value) : value;
}

/** The browser tests click on predicates: a second click on the same predicate unselects it. */
function toggled(clicked: string[]) {
    const selected = new Set<string>();
    for (const predicate of clicked) {
        if (!selected.delete(predicate)) {
            selected.add(predicate);
        }
    }
    return [...selected];
}

export class TestRecipe {
    private ingredients: Ingredient[] = [];
    private the_input = '';
    private encode_the_input = false;
    private decode_the_output = false;
    private loaded!: LoadedOperations;
    private clingo_run!: ClingoRun;

    /** The browser tests open recipe links with `recipe.page.goto('/#...')`: the recipe of the link replaces this one. */
    readonly page = {
        goto: async (url: string) => {
            const data = decode_recipe_hash(url.slice(url.indexOf('#')));
            this.ingredients = data.recipe;
            this.the_input = data.input;
            this.encode_the_input = data.encode_input;
            this.decode_the_output = data.decode_output;
        },
        reload: async () => { /* nothing to reload */ },
    };

    static async create(_page?: unknown) {
        const res = new TestRecipe();
        [res.loaded, res.clingo_run] = await load_environment();
        return res;
    }

    async delay(time: number) {
        return new Promise(resolve => setTimeout(resolve, time));
    }

    async pause() { /* nothing to pause */ }

    async complete_baking() { /* recipes run when the output is checked */ }

    async input(input: string, trim = true, encode = false) {
        this.the_input = trim ? input.trim() : input;
        if (encode) {
            this.encode_the_input = !this.encode_the_input;
        }
    }

    async click_pause_baking() { /* recipes run when the output is checked */ }

    async ingredient(operation: string, options: Record<string, unknown> = {}) {
        const logic = this.loaded.operations.get(operation);
        if (logic === undefined) {
            throw new Error(`${operation} cannot run in Node: ${this.loaded.unavailable.get(operation.replace(/ /g, '')) ?? 'unknown operation'}`);
        }
        const id = `${operation}-${this.ingredients.length + 1}`;
        this.ingredients.push({
            id,
            operation,
            options: {
                stop: false, apply: true, show: true, readonly: false, hide_header: false,
                ...get_defaults(logic.default_extra_options), ...options,
            },
        });
        return ingredient_handle(id);
    }

    private async run() {
        const report = await run_recipe_in_node(
            { recipe: this.ingredients, input: this.the_input, encode_input: this.encode_the_input, decode_output: this.decode_the_output },
            { clingo_run: this.clingo_run, operations: this.loaded.operations },
        );
        return report;
    }

    private static as_text(models: Model[], decode: boolean) {
        return decode ? format_decoded_models(models) : format_models(models);
    }

    /** As Playwright's toHaveText with a string: whitespace is collapsed (and trimmed). */
    private static expect_text(actual: string, expected: string, message: string) {
        const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
        expect(normalize(actual), message).toBe(normalize(expected));
    }

    /** The output of the recipe; `decode` clicks the Decode button (toggling the setting of the recipe). */
    async output(output: string, trim = true, decode = false) {
        const the_output = trim ? output.trim() : output;
        const report = await this.run();
        TestRecipe.expect_text(TestRecipe.as_text(report.output, decode !== this.decode_the_output), the_output, report.errors.join('\n'));
    }

    /** The Output ingredient shows the models it receives: the output of the recipe so far. */
    async output_ingredient(output: string, trim = true) {
        const the_output = trim ? output.trim() : output;
        const report = await this.run();
        TestRecipe.expect_text(TestRecipe.as_text(report.output, false), the_output, report.errors.join('\n'));
        return this.ingredient('Output');
    }

    /** Output Encoded Content shows the decoded content of the atoms of the predicate it receives. */
    async output_encoded_content(expected_output: string, trim = true, {
        predicate = '__base64__',
        echo = false,
    } = {}) {
        const the_output = trim ? expected_output.trim() : expected_output;
        const report = await this.run();
        const shown = report.output.flatMap(model => model
            .filter(atom => atom.predicate === predicate)
            .map(atom => Base64.decode(atom.terms[0].string)));
        TestRecipe.expect_text(shown.join('\n'), the_output, report.errors.join('\n'));
        return this.ingredient('Output Encoded Content', { predicate, echo });
    }

    async encode(content: string, trim = true, predicate = '__base64__') {
        return this.ingredient('Encode', { content: trim ? content.trim() : content, predicate });
    }

    async select_predicates(...predicates: string[]) {
        return this.ingredient('Select Predicates', { predicates: toggled(predicates) });
    }

    async json_path(query: string, output_predicate: string, click_echo = false) {
        return this.ingredient('JSON Path', { query, output_predicate, echo_encoded_content: click_echo });
    }

    async wrap(predicate: string) {
        return this.ingredient('Wrap', { predicate });
    }

    async unwrap(predicate: string) {
        return this.ingredient('Unwrap', { predicate });
    }

    async union(rules = '') {
        return this.ingredient('Union', { rules: rules.trim() });
    }

    async intersection(rules = '') {
        return this.ingredient('Intersection', { rules: rules.trim() });
    }

    async input_union() {
        return this.ingredient('Input Union');
    }

    async input_intersection() {
        return this.ingredient('Input Intersection');
    }

    async unique_consecutive() {
        return this.ingredient('Unique Consecutive');
    }

    async select_model(model_index: number) {
        return this.ingredient('Select Model', { model_index });
    }

    async remove_errors(filter = '') {
        return this.ingredient('@deprecated/Remove Errors', { filter });
    }

    async meta_models(semantics: 'Stable' | 'Supported' | 'Classical' | 'Here and There') {
        return this.ingredient(`Meta ${semantics} Models`);
    }

    async search_models(rules: string, {
        number = 1,
        click_raise_error = false,
        click_use_constraints = false,
        decode_predicate = '__base64__'
    } = {}) {
        return this.ingredient('Search Models', {
            rules: rules.trim(), number, raises: !click_raise_error, input_as_constraints: click_use_constraints,
            decode_predicate,
        });
    }

    async optimize(rules: string, {
        number = 1,
        click_raise_error = false,
        click_use_constraints = false,
        decode_predicate = '__base64__'
    } = {}) {
        return this.ingredient('Optimize', {
            rules: rules.trim(), number, raises: !click_raise_error, input_as_constraints: click_use_constraints,
            decode_predicate,
        });
    }

    async reify_program(rules: string, {
        use_constraints = false,
        decode_predicate = '__base64__'
    } = {}) {
        return this.ingredient('Reify Program', { rules: rules.trim(), input_as_constraints: use_constraints, decode_predicate });
    }

    async unreify_program({
        encode_predicate = '__base64__',
        atom_predicate = '__atom__',
        echo = false,
    } = {}) {
        return this.ingredient('Unreify Program', { encode_predicate, atom_predicate, echo });
    }

    async lua(content: string, encode_predicate = '__base64__') {
        return this.ingredient('Lua @-terms', { content: content.trim(), encode_predicate });
    }

    async index(predicate = '__index__') {
        return this.ingredient('Index', { predicate });
    }

    async merge(predicate = '__model__') {
        return this.ingredient('Merge', { predicate });
    }

    async split(predicate = '__model__') {
        return this.ingredient('Split', { predicate });
    }

    async sort_by_increasing_size() {
        return this.ingredient('Sort by Increasing Size');
    }

    async sort_by_decreasing_size() {
        return this.ingredient('Sort by Decreasing Size');
    }

    async sort_by_predicate_or_argument(sort_index: number, click_descending = false) {
        return this.ingredient('Sort by Predicate or Argument', { sort_index: Number(sort_index), descending: click_descending });
    }

    async sort_canonical() {
        return this.ingredient('Sort Canonical');
    }

    async sort_models_canonically(...predicates: string[]) {
        return this.ingredient('Sort Models Canonically', { ignored_predicates: toggled(predicates) });
    }

    async reverse_models() {
        return this.ingredient('Reverse Models');
    }

    async unique(...predicates: string[]) {
        return this.ingredient('Unique', { ignored_predicates: toggled(predicates) });
    }

    async remove_empty_models(...predicates: string[]) {
        return this.ingredient('Remove Empty Models', { ignored_predicates: toggled(predicates) });
    }

    async symmetric_closure(input_predicate: string, closure_predicate: string, encode_predicate: string) {
        return this.ingredient('Symmetric Closure', { input_predicate, closure_predicate, encode_predicate });
    }

    async transitive_closure(input_predicate: string, closure_predicate: string, encode_predicate: string) {
        return this.ingredient('Transitive Closure', { input_predicate, closure_predicate, encode_predicate });
    }

    async extensional_relation(content: string, predicate = '__edb__') {
        return this.ingredient('Extensional Relation', { instances: content, predicate });
    }

    async graph(predicate: string, click_echo = false) {
        return this.ingredient('Graph', { predicate, echo: click_echo });
    }

    async parse_csv({
        decode_predicate = '__base64__',
        click_echo = false,
        separator = 'TAB',
        output_predicate = '__cell__',
    } = {}) {
        return this.ingredient('Parse CSV', { decode_predicate, echo_encoded_content: click_echo, separator, output_predicate });
    }

    async generate_csv({
        input_predicate = '__cell__',
        echo = false,
        encode_predicate = '__base64__',
        separator = 'TAB',
    } = {}) {
        return this.ingredient('Generate CSV', { input_predicate, echo_input: echo, encode_predicate, separator });
    }

    async recipe({
        url = '',
    } = {}) {
        return this.ingredient('Recipe', { url });
    }

    async encode_input({
        predicate = '__base64__',
        echo = false,
    } = {}) {
        return this.ingredient('Encode Input', { predicate, echo_input: echo });
    }

    async decode_input({
        predicate = '__base64__',
        include_others = false,
        echo = false,
    } = {}) {
        return this.ingredient('Decode Input', { predicate, include_others, echo });
    }

    async project_argument({
        index = 1,
    } = {}) {
        return this.ingredient('Project Argument', { index: Number(index) });
    }

    async introspection_terms({
        predicate = '__base64__',
        at_terms = {} as Record<string, string>,
    } = {}) {
        const defaults = get_defaults(this.loaded.operations.get('Introspection Terms').default_extra_options);
        return this.ingredient('Introspection Terms', {
            encode_predicate: predicate,
            at_terms: {...defaults.at_terms as Record<string, string>, ...at_terms},
        });
    }

    async lua_string_at_terms({
        predicate = '__base64__',
    } = {}) {
        return this.ingredient('@deprecated/Lua String @-terms', { encode_predicate: predicate });
    }

    async regex_substitution({
        predicate = '__base64__',
        pattern = '',
        pattern_flags = '',
        replacement = '',
    } = {}) {
        return this.ingredient('Regex Substitution', { decode_predicate: predicate, pattern, pattern_flags, replacement });
    }

    async expand_mustache_queries({
        predicate = '__base64__',
        multi_stage = false,
    } = {}) {
        return this.ingredient('Expand Mustache Queries', { predicate, recursively: multi_stage });
    }

    async slider({
        output_predicate = '__slider__',
        minimum_value = '1',
        maximum_value = '10',
        value = '1',
    } = {}) {
        return this.ingredient('Slider', {
            output_predicate, min: number_or_string(minimum_value), max: number_or_string(maximum_value),
            value: number_or_string(value),
        });
    }

    async store() {
        return this.ingredient('Store');
    }

    async restore({
        store = '',
        echo = false,
    } = {}) {
        return this.ingredient('Restore', { store, echo });
    }

    async extract_facts({
        predicate = '__base64__',
        echo = false,
        block_process = false,
        raise_error = false,
    } = {}) {
        return this.ingredient('Extract Facts', { predicate, echo, block_process, raise_error });
    }
}
