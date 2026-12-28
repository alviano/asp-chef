import {expect, type Page} from '@playwright/test';

export class TestRecipe {
    private readonly page;

    private constructor(page) {
        this.page = page;
    }

    static async create(page) {
        const res = new TestRecipe(page);
        await visit_homepage_and_accept_privacy_policy(page);
        return res;
    }

    async delay(time: number) {
        return new Promise(resolve => setTimeout(resolve, time));
    }

    async pause() {
        return await this.page.pause();
    }

    // generous timeouts: tests run in parallel, and loading clingo.wasm and all operations is slow under load
    async complete_baking(timeout = 15000) {
        await with_d_test_elements(this.page.getByTestId("AspChef-baking-bar"), async (location) => {
            await expect(await location.locator('.d-test')).toHaveText("Ready!", { timeout: timeout });
        });
    }

    async click_pause_baking() {
        await this.page.getByTestId("RecipePanel-pause-baking").click();
    }

    async input(input: string, trim = true, encode = false) {
        const the_input = trim ? input.trim() : input;
        if (encode) {
            await this.page.getByTestId('InputPanel').getByRole('button', { name: 'Encode' }).click();
        }
        await this.page.getByTestId("InputPanel-textarea").getByRole('textbox').fill(the_input);
        await with_d_test_elements(this.page.getByTestId("InputPanel-textarea"), async () => {
            await expect(await this.page.getByTestId("InputPanel-textarea").locator('.d-test')).toHaveText(the_input);
        });
    }

    async ingredient(operation: string, callback: (ingredient) => Promise<void> = async () => { /* empty */ }) {
        const locator = add_ingredient(this.page, operation);
        await locator.then(callback);
        return locator;
    }

    async ingredient_with_d_test_elements(operation: string, callback: (ingredient) => Promise<void> = async () => { /* empty */ }) {
        const locator = add_ingredient(this.page, operation);
        await locator.then(async (locator) => {
            await with_d_test_elements(locator, async ingredient => {
                await callback(ingredient);
            });
        });
        return locator;
    }

    async output(output: string, trim = true, decode = false) {
        const the_output = trim ? output.trim() : output;
        if (decode) {
            await this.page.getByTestId('OutputPanel').getByRole('button', { name: 'Decode' }).click();
        }
        await this.complete_baking();
        await with_d_test_elements(this.page.getByTestId("OutputPanel-textarea"), async (location) => {
            await expect(await location.locator('.d-test')).toHaveText(the_output, { timeout: 15000 });     // it can be still baking: "Ready!" may be from before the last change
        });

        await this.delay(150);    // wait for the URL to update
        await this.page.goto('/headless#' + this.page.url().split('#')[1]);
        await expect(await this.page.getByTestId("Headless-output")).toHaveText(the_output, { timeout: 20000 });
    }

    async output_ingredient(output: string, trim = true) {
        const the_output = trim ? output.trim() : output;
        return this.ingredient_with_d_test_elements('Output', async ingredient => {
            await expect(await ingredient.locator('.d-test')).toHaveText(the_output);
        });
    }

    async output_encoded_content(expected_output: string, trim = true, {
        predicate = '__base64__',
        echo = false,
    } = {}) {
        const the_output = trim ? expected_output.trim() : expected_output;
        return this.ingredient_with_d_test_elements('Output Encoded Content', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('OutputEncodedContent-predicate').fill(predicate);
            if (echo) {
                await ingredient.getByLabel('Keep encoded content', { exact: true }).click();
            }
            await expect(await ingredient.getByTestId("OutputEncodedContent-textarea").locator('.d-test')).toHaveText(the_output);
        });
    }

    async markdown(callback, {
        predicate = '__base64__',
        echo = false,
    } = {}) {
        return this.ingredient('Markdown', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('Markdown-predicate').fill(predicate);
            if (echo) {
                await ingredient.getByLabel('Keep encoded content', { exact: true }).click();
            }
            await callback(await ingredient.getByTestId("Markdown-output"));
        });
    }

    async encode(content: string, trim = true, predicate = '__base64__') {
        return await this.ingredient('Encode', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('Encode-content').getByRole('textbox').fill(trim ? content.trim() : content);
            await ingredient.getByPlaceholder('predicate').fill(predicate);
        });
    }

    async select_predicates(...predicates: string[]) {
        return await this.ingredient('Select Predicates', async ingredient => {
            for (const predicate of predicates) {
                await ingredient.getByTestId(`SelectPredicates-${predicate}`).click();
            }
        });
    }

    async json_path(query: string, output_predicate: string, click_echo = false) {
        return await this.ingredient('JSON Path', async ingredient => {
            await ingredient.getByTestId('JSONPath-query').fill(query);
            await ingredient.getByTestId('JSONPath-output-predicate').fill(output_predicate);
            if (click_echo) {
                await ingredient.getByRole('button').filter({ hasText: 'Echo' }).click();
            }
        });
    }

    async wrap(predicate: string) {
        return await this.ingredient('Wrap', async wrap => {
            await wrap.getByTestId('Wrap-predicate').fill(predicate);
        });
    }

    async unwrap(predicate: string) {
        return await this.ingredient('Unwrap', async ingredient => {
            await ingredient.getByTestId('Unwrap-predicate').fill(predicate);
        });
    }

    async minizinc(model: string, {
        number = 1,
    } = {}) {
        return this.ingredient('MiniZinc', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('MiniZinc-model').getByRole('textbox').fill(model.trim());
            await ingredient.getByTestId('MiniZinc-number').fill(`${number}`);
        });
    }

    async union(rules = '') {
        return this.ingredient('Union', async ingredient => {
            await ingredient.getByTestId('Union-rules').getByRole('textbox').fill(rules.trim());
        });
    }

    async intersection(rules = '') {
        return this.ingredient('Intersection', async ingredient => {
            await ingredient.getByTestId('Intersection-rules').getByRole('textbox').fill(rules.trim());
        });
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
        return this.ingredient('Select Model', async ingredient => {
            // a slider (it can't be filled): its value is set, as by the user, after the input models are counted
            // (the maximum of the slider is the number of input models)
            await this.complete_baking();
            await expect(ingredient.locator('input[type=range]')).toHaveAttribute('max', /^[1-9][0-9]*$/);
            await expect.poll(async () => Number(await ingredient.locator('input[type=range]').getAttribute('max')))
                .toBeGreaterThanOrEqual(model_index);
            await ingredient.locator('input[type=range]').evaluate((input: HTMLInputElement, value) => {
                input.value = `${value}`;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
            }, model_index);
        });
    }

    async remove_errors(filter = '') {
        return this.ingredient('@deprecated/Remove Errors', async ingredient => {
            await ingredient.getByRole('searchbox').fill(filter);
        });
    }

    // Meta Stable Models, Meta Supported Models, Meta Classical Models, Meta Here and There Models
    async meta_models(semantics: 'Stable' | 'Supported' | 'Classical' | 'Here and There') {
        return this.ingredient(`Meta ${semantics} Models`);
    }

    async search_models(rules: string, {
        number = 1,
        click_raise_error = false,
        click_use_constraints = false,
        decode_predicate = '__base64__'
    } = {}) {
        return this.ingredient('Search Models', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('SearchModels-rules').getByRole('textbox').fill(rules.trim());
            await ingredient.getByTestId('SearchModels-models').fill(`${number}`);
            await ingredient.getByTestId('SearchModels-decode-predicate').fill(decode_predicate);
            if (click_raise_error) {
                await ingredient.getByLabel('Error if the number differs', { exact: true }).click();
            }
            if (click_use_constraints) {
                await ingredient.getByLabel('Input as constraints', { exact: true }).click();
            }
        });
    }

    async optimize(rules: string, {
        number = 1,
        click_raise_error = false,
        click_use_constraints = false,
        decode_predicate = '__base64__'
    } = {}) {
        return this.ingredient('Optimize', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('Optimize-rules').getByRole('textbox').fill(rules.trim());
            await ingredient.getByTestId('Optimize-models').fill(`${number}`);
            await ingredient.getByTestId('Optimize-decode-predicate').fill(decode_predicate);
            if (click_raise_error) {
                await ingredient.getByLabel('Error if the number differs', { exact: true }).click();
            }
            if (click_use_constraints) {
                await ingredient.getByLabel('Input as constraints', { exact: true }).click();
            }
        });
    }

    async reify_program(rules: string, {
        use_constraints = false,
        decode_predicate = '__base64__'
    } = {}) {
        return this.ingredient('Reify Program', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('ReifyProgram-rules').getByRole('textbox').fill(rules.trim());
            await ingredient.getByTestId('ReifyProgram-decode-predicate').fill(decode_predicate);
            if (use_constraints) {
                await ingredient.getByLabel('Input as constraints', { exact: true }).click();
            }
        });
    }

    async unreify_program({
        encode_predicate = '__base64__',
        atom_predicate = '__atom__',
        echo = false,
    } = {}) {
        return this.ingredient('Unreify Program', async ingredient => {
            await ingredient.getByTestId('UnreifyProgram-encode-predicate').fill(encode_predicate);
            await ingredient.getByTestId('UnreifyProgram-atom-predicate').fill(atom_predicate);
            if (echo) {
                await ingredient.getByRole('button').filter({ hasText: 'Echo' }).click();
            }
        });
    }

    async lua(content: string, encode_predicate = '__base64__') {
        return this.ingredient('Lua @-terms', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('Lua-content').getByRole('textbox').fill(content.trim());
            await ingredient.getByTestId('Lua-encode-predicate').fill(encode_predicate);
        });
    }

    async index(predicate = '__index__') {
        return this.ingredient('Index', async ingredient => {
            await ingredient.getByTestId('Index-predicate').fill(predicate);
        });
    }

    async merge(predicate = '__model__') {
        return this.ingredient('Merge', async ingredient => {
            await ingredient.getByTestId('Merge-predicate').fill(predicate);
        });
    }

    async split(predicate = '__model__') {
        return this.ingredient('Split', async ingredient => {
            await ingredient.getByTestId('Split-predicate').fill(predicate);
        });
    }

    async sort_by_increasing_size() {
        return this.ingredient('Sort by Increasing Size');
    }

    async sort_by_decreasing_size() {
        return this.ingredient('Sort by Decreasing Size');
    }

    async sort_by_predicate_or_argument(sort_index, click_descending = false) {
        return this.ingredient('Sort by Predicate or Argument', async ingredient => {
            await ingredient.getByTestId('SortByPredicateOrArgument-sort-index').fill(`${sort_index}`);
            if (click_descending) {
                await ingredient.getByLabel('Descending', { exact: true }).click();
            }
        });
    }

    async sort_canonical() {
        return this.ingredient('Sort Canonical');
    }

    async sort_models_canonically(...predicates: string[]) {
        return this.ingredient('Sort Models Canonically', async ingredient => {
            for (const predicate of predicates) {
                await ingredient.getByRole('checkbox', { name: predicate, exact: true }).click();
            }
        });
    }

    async reverse_models() {
        return this.ingredient('Reverse Models');
    }

    async unique(...predicates: string[]) {
        return this.ingredient('Unique', async ingredient => {
            for (const predicate of predicates) {
                await ingredient.getByRole('checkbox', { name: predicate, exact: true }).click();
            }
        });
    }

    async remove_empty_models(...predicates: string[]) {
        return this.ingredient('Remove Empty Models', async ingredient => {
            for (const predicate of predicates) {
                await ingredient.getByRole('checkbox', { name: predicate, exact: true }).click();
            }
        });
    }

    async symmetric_closure(input_predicate, closure_predicate, encode_predicate) {
        return this.ingredient('Symmetric Closure', async ingredient => {
            await ingredient.getByTestId('SymmetricClosure-input-predicate').fill(input_predicate);
            await ingredient.getByTestId('SymmetricClosure-closure-predicate').fill(closure_predicate);
            await ingredient.getByTestId('SymmetricClosure-encode-predicate').fill(encode_predicate);
        });
    }

    async transitive_closure(input_predicate, closure_predicate, encode_predicate) {
        return this.ingredient('Transitive Closure', async ingredient => {
            await ingredient.getByTestId('TransitiveClosure-input-predicate').fill(input_predicate);
            await ingredient.getByTestId('TransitiveClosure-closure-predicate').fill(closure_predicate);
            await ingredient.getByTestId('TransitiveClosure-encode-predicate').fill(encode_predicate);
        });
    }

    async extensional_relation(content, predicate = '__edb__') {
        return this.ingredient('Extensional Relation', async ingredient => {
            await ingredient.getByTestId('ExtensionalRelation-content').getByRole('textbox').fill(content);
            await ingredient.getByTestId('ExtensionalRelation-predicate').fill(predicate);
        });
    }

    async graph(predicate, click_echo = false) {
        return this.ingredient('Graph', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('Graph-predicate').fill(predicate);
            if (click_echo) {
                await ingredient.getByLabel('Keep the description', { exact: true }).click();
            }
        });
    }

    async parse_csv({
        decode_predicate = '__base64__',
        click_echo = false,
        separator = 'TAB',
        output_predicate = '__cell__',
                    } = {}) {
        return this.ingredient('Parse CSV', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('ParseCSV-decode-predicate').fill(decode_predicate);
            await ingredient.getByTestId('ParseCSV-separator').fill(separator);
            if (click_echo) {
                await ingredient.getByLabel('Keep encoded content', { exact: true }).click();
            }
            await ingredient.getByTestId('ParseCSV-output-predicate').fill(output_predicate);
        });
    }

    async generate_csv({
        input_predicate = '__cell__',
        echo = false,
        encode_predicate = '__base64__',
        separator = 'TAB',
                    } = {}) {
        return this.ingredient('Generate CSV', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('GenerateCSV-input-predicate').fill(input_predicate);
            await ingredient.getByTestId('GenerateCSV-separator').fill(separator);
            if (echo) {
                await ingredient.getByLabel('Keep the input', { exact: true }).click();
            }
            await ingredient.getByTestId('GenerateCSV-encode-predicate').fill(encode_predicate);
        });
    }

    async table({
        input_one_atom_per_line = undefined,
        search = [],
        order = [],
                } = {}) {
        const models: Array<Array<string>> = input_one_atom_per_line !== undefined ?
            input_one_atom_per_line.split('§').map(model => model.trim().split('\n')) : undefined;
        return this.ingredient('Table', async ingredient => {
            if (models !== undefined) {
                // expecting # of models + # of atoms rows
                const number_of_rows = models.reduce((count, model) => count + model.length, models.length);
                await expect(await ingredient.getByTestId("Table").locator('tr')).toHaveCount(number_of_rows);
            }
            for (const search_pair of search) {
                expect(models !== undefined);
                await ingredient.getByTestId('Table-search').fill(search_pair.string);
                await expect(await ingredient.getByTestId("Table").locator('tr')).toHaveCount(search_pair.expected + models.length);
            }
            for (const order_pair of order) {
                const id = order_pair.desc ? `Table-sort-desc-${order_pair.index}`
                    : `Table-sort-asc-${order_pair.index}`;
                await ingredient.getByTestId(id).click();
            }
        });
    }

    async recipe({
        url = '',
                 } = {}) {
        return this.ingredient('Recipe', async ingredient => {
            if (url) {
                await ingredient.getByTestId('Recipe-url').fill(url);
            }
        });
    }

    async encode_input({
        predicate = '__base64__',
        echo = false,
                 } = {}) {
        return this.ingredient('Encode Input', async ingredient => {
            await ingredient.getByTestId('EncodeInput-predicate').fill(predicate);
            if (echo) {
                await ingredient.getByRole('button', { name: 'Echo' }).click();
            }
        });
    }

    async decode_input({
        predicate = '__base64__',
        include_others = false,
        echo = false,
                 } = {}) {
        return this.ingredient('Decode Input', async ingredient => {
            await ingredient.getByTestId('DecodeInput-predicate').fill(predicate);
            if (include_others) {
                await ingredient.getByRole('button', { name: 'Include Others' }).click();
            }
            if (echo) {
                await ingredient.getByRole('button', { name: 'Echo' }).click();
            }
        });
    }

    async project_argument({
        index = 1,
                 } = {}) {
        return this.ingredient('Project Argument', async ingredient => {
            await ingredient.getByTestId('ProjectArgument-index').fill(`${index}`);
        });
    }

    async introspection_terms({
        predicate = '__base64__',
        at_terms = {} as Record<string, string>,   // e.g. {error: 'fail'}: other names of the @-terms
                 } = {}) {
        return this.ingredient('Introspection Terms', async ingredient => {
            await ingredient.getByTestId('IntrospectionTerms-encode-predicate').fill(predicate);
            for (const [term, name] of Object.entries(at_terms)) {
                await ingredient.getByTestId(`IntrospectionTerms-${term}`).fill(name);
            }
        });
    }

    async lua_string_at_terms({
        predicate = '__base64__',
                 } = {}) {
        return this.ingredient('@deprecated/Lua String @-terms', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('LuaString@-terms-encode-predicate').fill(predicate);
        });
    }

    async regex_substitution({
        predicate = '__base64__',
        pattern = '',
        pattern_flags = '',
        replacement = '',
                 } = {}) {
        return this.ingredient('Regex Substitution', async ingredient => {
            await ingredient.getByTestId('RegexSubstitution-predicate').fill(predicate);
            await ingredient.getByTestId('RegexSubstitution-pattern').fill(pattern);
            await ingredient.getByTestId('RegexSubstitution-pattern-flags').fill(pattern_flags);
            await ingredient.getByTestId('RegexSubstitution-replacement').fill(replacement);
        });
    }

    async expand_mustache_queries({
        predicate = '__base64__',
        multi_stage = false,
    } = {}) {
        return this.ingredient('Expand Mustache Queries', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('ExpandMustacheQueries-predicate').fill(predicate);
            if (multi_stage) {
                await ingredient.getByLabel('Expand queries again', { exact: true }).click();
            }
        });
    }

    async slider({
         output_predicate = '__slider__',
         minimum_value = '1',
         maximum_value = '10',
         value = '1',
                 } = {}) {
        return this.ingredient('Slider', async ingredient => {
            await open_options(ingredient);
            await ingredient.getByTestId('Slider-min').fill(minimum_value);
            await ingredient.getByTestId('Slider-max').fill(maximum_value);
            await with_d_test_elements(ingredient, async (ingredient) => {
                await ingredient.getByTestId('Slider-value').fill(value);
            });
            await ingredient.getByTestId('Slider-output-predicate').fill(output_predicate);
        });
    }

    async store() {
        return this.ingredient('Store');
    }

    async restore({
         store = '',
         echo = false,
                 } = {}) {
        return this.ingredient('Restore', async ingredient => {
            await ingredient.getByTestId('Restore-store').selectOption(store);
            if (echo) {
                await ingredient.getByLabel('Add to the input', { exact: true }).click();
            }
        });
    }

    async extract_facts({
        predicate = '__base64__',
        echo = false,
        block_process = false,
        raise_error = false,
                 } = {}) {
        return this.ingredient('Extract Facts', async ingredient => {
            await ingredient.getByTestId('ExtractFacts-predicate').fill(`${predicate}`);
            if (echo) {
                await ingredient.getByRole('button', { name: 'Echo' }).click();
            }
            if (block_process) {
                await ingredient.getByRole('button', { name: 'Block Process' }).click();
            }
            if (raise_error) {
                await ingredient.getByRole('button', { name: 'Raise Error' }).click();
            }
        });
    }

}

export async function visit_homepage_and_accept_privacy_policy(page) {
    await page.addInitScript(() => localStorage.setItem('operations-order', 'name'));     // all in view
    await page.goto('/');
    await page.getByRole('button').filter({ hasText: 'Accept and close' }).click();

    // activate test mode (workaround for code-mirror)
    await page.getByTestId('OperationsDetail-search').fill('TEST-3faf3fb6-5c02-451a-be19-2a55708d5194');
    await page.getByTestId('OperationsDetail-search').fill('');
    await page.getByTestId('OperationsDetail-search').blur();
}

export async function with_d_test_elements(location, callback) {
    await location.locator('.d-test').evaluateAll(elements => elements.forEach(element => element.style.display = 'block'));
    await callback(location);
    await location.locator('.d-test').evaluateAll(elements => elements.forEach(element => element.style.display = 'none'));
}

export async function check_recipe(page, input, expected_output) {
    await page.getByTestId("InputPanel-textarea").getByRole('textbox').fill(input);
    await with_d_test_elements(page.getByTestId("InputPanel-textarea"), async () => {
        await expect(await page.getByTestId("InputPanel-textarea").locator('.d-test')).toHaveText(input);
    });
    await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async () => {
        await expect(await page.getByTestId("OutputPanel-textarea").locator('.d-test')).toHaveText(expected_output);
    });
}

export async function add_ingredient(page, operation) {
    const operations = await page.getByTestId('Operation').count();
    await page.getByTestId('OperationsPanel-list').getByRole('button', { name: operation, exact: true }).click();
    if (operation === 'Interceptor') {      // a line
        await expect(page.getByTestId('Interceptor')).toContainText(`#${operations + 1}.`);
        return page.getByTestId('Interceptor');
    }
    const locator = page.getByTestId('Operation').filter({ has: page.locator('h5', { hasText: `#${operations + 1}.` }) });
    await expect(locator.locator('h5').getByText(`#${operations + 1}. ${operation}`)).toBeVisible();
    return locator;
}

/** The options of an ingredient that are not always visible. */
export async function open_options(ingredient) {
    await ingredient.getByTestId('Options-toggle').click();
}

/** An entry of the menu at the right of the top bar. */
export async function choose_in_menu(page: Page, name: string) {
    await page.getByRole('button', { name: 'Recipe menu' }).click();
    await page.getByRole('menu', { name: 'Recipe menu' }).getByText(name, { exact: true }).click();
}
