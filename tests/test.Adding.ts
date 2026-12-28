import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * Adding ingredients: Ctrl K, the + between two ingredients with the number of models, the line of the interceptor.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const search = (id: string, rules: string, options = {}) => ({ id, operation: 'Search Models', options: { ...common, rules, number: 0,
    raises: false, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false, ...options } });
const recipe = [search('1', '{b}.'), search('2', 'c.', { apply: false }), search('3', ':- b.')];

test.describe("Adding ingredients", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, json = {}) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('operations-order', 'name');
        });
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe, ...json })}%21`);
        await expect(page.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
    }

    const names = (page) => page.getByTestId('Operation').locator('h5').filter({ hasText: '#' });

    test("the number of models after each ingredient, and the models", async ({ page }) => {
        await open(page);
        const counts = page.getByTestId('ModelCount');
        await expect(counts).toHaveText(['2 models', '2 models', '1 model'], { timeout: 15000 });
        await counts.first().click();
        const models = page.getByTestId('ModelsPeek').getByTestId('ModelsPeek-model');
        await expect(models).toHaveCount(2);
        await expect(page.getByTestId('ModelsPeek')).toContainText('b.');
        await models.first().getByRole('button').click();
        await expect(models.first().locator('.atoms')).toHaveCount(0);
        await expect(models.last().locator('.atoms')).toHaveCount(1);
        await counts.first().click();
        await expect(page.getByTestId('ModelsPeek')).toHaveCount(0);
    });

    test("Table adds its rows in steps, and searches in all of them", async ({ page }) => {
        const table = (rules: string, number: number) => [{ id: '1', operation: 'Search Models', options: { ...common, rules, number } },
            { id: '2', operation: 'Table', options: { ...common, search: '', hide_search: false, hide_model_index: false, hide_sort_buttons: false } }];
        await open(page, { recipe: table('p(1..1200).', 1) });
        const rows = page.locator('[data-testid="Table"] tbody tr'), more = page.getByTestId('Table-more');
        await expect(more).toHaveText('701 more rows', { timeout: 15000 });
        await expect(rows).toHaveCount(500);
        await page.getByTestId('Table-search').fill('p\\(11\\d\\d\\)');
        await expect(rows).toHaveCount(100);
        await expect(rows.first()).toContainText('1100');
        await expect(more).toHaveCount(0);
        await page.getByTestId('Table-search').fill('p(');      // not yet an expression: everything
        await expect(rows).toHaveCount(500);
        await more.click();
        await expect(rows).toHaveCount(1201);     // with that of the input
        await expect(more).toHaveCount(0);

        await open(page, { recipe: table('{a(1..8)}.', 0) });
        await page.reload();
        await expect(more).toContainText('more row', { timeout: 15000 });
        expect(await page.getByTestId('Table').count()).toBeLessThan(110);
    });

    test("Table scrolls when there are many models, and its height can be chosen", async ({ page }) => {
        const errors = [];
        await page.addInitScript(() => addEventListener('error', event => console.error(`uncaught: ${event.message}`)));
        page.on('console', message => { if (message.text().startsWith('uncaught')) errors.push(message.text()); });
        const table = (rules: string) => [{ id: '1', operation: 'Search Models', options: { ...common, rules, number: 0 } },
            { id: '2', operation: 'Table', options: { ...common, height: undefined, search: '' } }];     // as in older recipes
        await open(page, { recipe: table('{a(1..5)}.') });
        const content = page.getByTestId('Table-content');
        const grip = page.locator('[data-testid="Table-content"] ~ [data-testid="HeightGrip"]');
        await expect(page.getByTestId('Table')).toHaveCount(32, { timeout: 15000 });
        await expect(content).toHaveCSS('height', '500px');
        await grip.press('ArrowUp');
        await expect(content).toHaveCSS('height', '480px');
        await grip.dblclick();
        await expect(content).toHaveCSS('height', '500px');

        await open(page, { input: [''], recipe: table('a.') });
        await page.reload();
        await expect(page.getByTestId('Table')).toHaveCount(1, { timeout: 15000 });
        expect((await content.boundingBox()).height).toBeLessThan(200);     // only as tall as its rows
        expect(errors).toEqual([]);
    });

    test("many models are closed, and not all in the page", async ({ page }) => {
        await open(page, { recipe: [search('1', '{q(1..7)}.')] });
        await page.getByTestId('ModelCount').click({ timeout: 15000 });
        const peek = page.getByTestId('ModelsPeek');
        const models = peek.getByTestId('ModelsPeek-model'), atoms = page.getByTestId('ModelsPeek').locator('.atoms');
        await expect(models).toHaveCount(50);
        await expect(atoms).toHaveCount(0);
        await peek.getByText('78 more models').click();
        await expect(models).toHaveCount(128);
        await models.last().getByRole('button').click();
        await expect(atoms).toHaveCount(1);
        await peek.getByTestId('ModelsPeek-open').click();
        await expect(atoms).toHaveCount(128);
        await peek.getByTestId('ModelsPeek-close').click();
        await expect(atoms).toHaveCount(0);
    });

    test("Graph with many models offers to choose one", async ({ page }) => {
        await open(page, { recipe: [search('1', '{b}.'), { id: 'g', operation: 'Graph', options: { ...common, predicate: '__graph__',
            echo: false, search: '', search_color: 'yellow', search_text_color: 'red' } }] });
        const warning = page.getByTestId('Graph-warning');
        await expect(warning).toContainText('Only the first of the 2 models', { timeout: 15000 });
        await warning.getByRole('button').click();
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Select Model/, /#3. Graph/]);
        await expect(warning).toHaveText('The model has no atoms __graph__: there is nothing to show.');
        await page.getByTestId('InputPanel').locator('.cm-content').fill('__graph__(node(a)).');
        await expect(warning).toHaveCount(0);
    });

    test("Graph with no model says so", async ({ page }) => {
        await open(page, { recipe: [search('1', ':- a.'), { id: 'g', operation: 'Graph', options: { ...common, predicate: '__graph__',
            echo: false, search: '', search_color: 'yellow', search_text_color: 'red' } }] });
        await expect(page.getByTestId('Graph-warning')).toHaveText('No model in input: there is nothing to show.', { timeout: 15000 });
    });

    test("Output has the first models open; decoded content is shown as text", async ({ page }) => {
        await open(page, { recipe: [search('1', '{q(1..3)}. __base64__("SGVsbG8gd29ybGQ=").')] });
        const output = page.getByTestId('OutputPanel');
        await expect(output.getByTestId('ModelsPeek-model')).toHaveCount(8, { timeout: 15000 });
        await expect(output.locator('.atoms')).toHaveCount(3);
        await expect(output.locator('.atoms').first()).toContainText('__base64__("SGVsbG8gd29ybGQ=").');
        await output.getByRole('button', { name: 'Decode' }).click();
        await expect(output.locator('.atoms').first()).toContainText('Hello world');
    });

    test("ASP has colors in the editors, and the separator of models is a line", async ({ page }) => {
        await open(page, { input: ['a.\n', '\nb(X) :- c(X), not d.  % why'] });
        const editor = page.getByTestId('InputPanel').locator('.cm-content');
        const color = (text: string) => editor.getByText(text, { exact: true }).first().evaluate(element => getComputedStyle(element).color);
        await expect(editor.getByText('% why')).toBeVisible();
        const colors = await Promise.all(['b', 'X', 'not', '% why'].map(color));
        expect(new Set(colors).size).toBe(4);
        await expect(editor.locator('.cm-models-separator')).toHaveText('§');
    });

    test("an error is counted as such, and ingredients that are not run have no number", async ({ page }) => {
        await open(page, { recipe: [search('1', 'b(X).'), search('2', '', { stop: true }), search('3', '')] });
        const gaps = page.getByTestId('IngredientGap');
        await expect(page.getByTestId('Operation').first()).toContainText('The recipe stops here', { timeout: 15000 });
        await expect(gaps.first()).toHaveText('');      // the ingredient tells its error
        await expect(gaps.last()).toHaveText('');
        await expect(gaps.last().getByRole('button')).toHaveCount(3);
    });

    test("the error of an ingredient that shows nothing is below it", async ({ page }) => {
        await open(page, { recipe: [search('1', 'b(X).', { hide_header: true, show: false }), search('2', '')] });
        await expect(page.getByTestId('IngredientGap').first()).toHaveText('1 error: the recipe stops here', { timeout: 15000 });
    });

    test("the last operations added are at the top of the list, that does not move while it is in use", async ({ page }) => {
        await open(page);
        const list = page.getByTestId('OperationsPanel-list');
        const recent = page.getByTestId('OperationsList-recent').getByRole('button');
        await expect(recent).toHaveCount(0);
        const clear = list.getByRole('button', { name: 'Clear', exact: true });
        await clear.click();
        await expect(names(page)).toHaveCount(4);
        const place = await clear.boundingBox();
        await list.getByRole('button', { name: 'Encode', exact: true }).click();
        expect(await clear.boundingBox()).toEqual(place);
        await expect(recent).toHaveCount(0);
        await page.getByTestId('TopBar').hover();
        await expect(recent).toHaveText(['Encode', 'Clear']);

        // the numbers include them, also after a reload; not when something is searched
        await page.reload();
        const filter = page.getByTestId('OperationsDetail-search');
        await filter.focus({ timeout: 15000 });
        await expect(recent).toHaveText([/^Encode/, /^Clear\s*\[1\]/]);
        await filter.press('1');
        await expect(names(page)).toHaveText([/Search/, /Search/, /Search/, /Clear/, /Encode/, /Clear/]);
        await filter.fill('union');
        await expect(recent).toHaveCount(0);
        await filter.press('Enter');
        await expect(names(page).last()).toHaveText(/^\W*\d+\. Union\s*$/);
    });

    test("the help of the field is on request, and does not take the focus", async ({ page }) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search'), help = page.getByTestId('OperationsDetail-help');
        await filter.click();
        await page.waitForTimeout(500);
        await expect(page.getByRole('tooltip')).toHaveCount(0);
        await help.getByRole('button').click();
        await expect(page.getByRole('tooltip')).toContainText('Alt+1');
        await expect(filter).toBeFocused();
    });

    test("in a narrow list the hint of the field is short", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 700 });
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search');
        await expect(filter).toHaveAttribute('placeholder', 'Find an operation');
        await page.setViewportSize({ width: 1000, height: 700 });
        await expect(filter).toHaveAttribute('placeholder', 'Find...');
        await expect(page.getByRole('searchbox', { name: 'Find an operation' })).toBeVisible();
    });

    test("the + adds an operation there", async ({ page }) => {
        await open(page);
        await page.getByTestId('IngredientGap').first().hover();
        await page.getByRole('button', { name: 'Add an ingredient after #1' }).click();
        await expect(page.getByTestId('Palette-place')).toHaveText('The new ingredient goes after #1. Search Models');
        await page.keyboard.type('nop');
        await page.keyboard.press('Enter');
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Nop/, /#3. Search Models/, /#4. Search Models/]);
        await expect(page.getByTestId('Palette-search')).toHaveCount(0);
    });

    test("the search is usable without the keyboard: every operation is listed, and it can be closed", async ({ page }) => {
        await open(page);
        const gap = page.getByTestId('IngredientGap').first();
        await gap.hover();
        await gap.getByRole('button', { name: 'Add an ingredient after #1' }).click();
        const options = page.getByRole('option');
        expect(await options.count()).toBeGreaterThan(100);
        await expect(options.first()).toContainText('Draws charts from the atoms of each model');
        await page.getByTestId('Palette-close').click();
        await expect(options).toHaveCount(0);

        await gap.hover();
        await gap.getByRole('button', { name: 'Add an ingredient after #1' }).click();
        await page.getByRole('listbox').first().hover();
        const unique = page.getByRole('option').filter({ has: page.getByText('Unique', { exact: true }) });
        await expect(unique).not.toBeInViewport();
        await expect(async () => {
            await page.mouse.wheel(0, 500);
            await expect(unique).toBeInViewport({ timeout: 100 });
        }).toPass();
        await expect(unique).toContainText(/^Unique \w+/);
        await unique.click();
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Unique/, /#3. Search Models/, /#4. Search Models/]);
    });

    test("the filter stays above the list of operations, that scrolls alone", async ({ page }) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search');
        const list = page.locator('.operations-column .operations-list');
        const before = await filter.boundingBox();
        await list.hover();
        await page.mouse.wheel(0, 1500);
        await expect.poll(() => list.evaluate(element => element.scrollTop)).toBeGreaterThan(1000);
        expect(await filter.boundingBox()).toEqual(before);
        const area = await list.boundingBox();
        expect(area.y).toBeGreaterThanOrEqual(before.y + before.height);
        expect(area.y + area.height).toBeLessThanOrEqual(page.viewportSize().height);
        await filter.fill('a');
        await expect.poll(() => list.evaluate(element => element.scrollTop)).toBe(0);
    });

    test("above the first ingredient, too", async ({ page }) => {
        await open(page);
        const start = page.getByTestId('IngredientGap-start');
        await expect(start).toHaveText('');
        await expect(start.getByRole('button')).toHaveCount(3);
        await start.hover();
        await start.getByRole('button', { name: 'Add an ingredient at the start' }).click();
        await expect(page.getByTestId('Palette-place')).toHaveText('The new ingredient goes at the start of the recipe');
        await page.keyboard.type('nop');
        await page.keyboard.press('Enter');
        await expect(names(page)).toHaveText([/#1. Nop/, /#2. Search Models/, /#3. Search Models/, /#4. Search Models/]);

        await start.hover();
        await start.getByRole('button', { name: 'New ingredients go at the start' }).click();
        await expect(page.getByTestId('Interceptor')).toContainText('#1. New ingredients go here');
        await expect(start).toHaveCount(0);     // the line is already there
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Clear', exact: true }).click();
        await expect(names(page).first()).toHaveText(/#1. Clear/);
    });

    test("two ingredients are swapped, and the interceptor is put between them", async ({ page }) => {
        await open(page, { recipe: [search('1', '{b}.'), { id: '2', operation: 'Nop', options: common }] });
        const gaps = page.getByTestId('IngredientGap');
        await expect(gaps.last().getByRole('button', { name: 'Swap' })).toHaveCount(0);
        await gaps.first().hover();
        await gaps.first().getByRole('button', { name: 'Swap #1 and #2' }).click();
        await expect(names(page)).toHaveText([/#1. Nop/, /#2. Search Models/]);
        await expect(page.getByTestId('ModelCount')).toHaveText(['1 model', '2 models']);
        await gaps.first().hover();
        await gaps.first().getByRole('button', { name: 'New ingredients go after #1' }).click();
        await expect(page.getByTestId('Interceptor')).toContainText('#2. New ingredients go here');
    });

    test("above the line where the recipe stops", async ({ page }) => {
        const nop = (id: string, options = {}) => ({ id, operation: 'Nop', options: { ...common, ...options } });
        await open(page, { recipe: [search('1', '{b}.', { stop: true }), nop('2')] });
        const gap = page.getByTestId('IngredientGap').first(), line = page.getByTestId('RecipePanel-stop');
        const item = (index: number) => page.locator('#recipe_ingredients > *').nth(index);
        await expect(gap).toHaveText('2 models', { timeout: 15000 });
        expect((await gap.boundingBox()).y).toBeLessThan((await line.boundingBox()).y);

        // a new ingredient is above the line: it runs
        await gap.hover();
        await gap.getByRole('button', { name: 'Add an ingredient after #1' }).click();
        await page.keyboard.type('merge');
        await page.keyboard.press('Enter');
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Merge/, /#3. Nop/]);
        await expect(line).toHaveCount(1);
        await expect(item(1).getByTestId('RecipePanel-stop')).toBeVisible();
        await expect(page.getByTestId('ModelCount')).toHaveText(['2 models', '1 model']);

        // also the interceptor, and what is added there; without it, the recipe still stops
        const second = page.getByTestId('IngredientGap').nth(1);
        await second.hover();
        await second.getByRole('button', { name: 'New ingredients go after #2' }).click();
        await expect(item(2).getByTestId('Interceptor')).toBeVisible();
        await expect(item(2).getByTestId('RecipePanel-stop')).toBeVisible();
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Unique', exact: true }).click();
        await expect(item(3).getByTestId('RecipePanel-stop')).toBeVisible();
        await page.getByTestId('Interceptor-remove').click();
        await expect(item(2).getByTestId('RecipePanel-stop')).toBeVisible();
        await expect(line).toHaveCount(1);

        // the line does not move if the ingredients around it are swapped
        const third = page.getByTestId('IngredientGap').nth(2);
        await third.hover();
        await third.getByRole('button', { name: 'Swap #3 and #4' }).click();
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Merge/, /#3. Nop/, /#4. Unique/]);
        await expect(item(2).getByTestId('RecipePanel-stop')).toBeVisible();
        await expect(line).toHaveCount(1);
    });

    test("Ctrl K finds operations and commands, also from an editor", async ({ page }) => {
        await open(page);
        await page.getByTestId('InputPanel').locator('.cm-content').click();
        await page.keyboard.press('ControlOrMeta+k');
        const field = page.getByTestId('Palette-search');
        await expect(field).toBeFocused();
        await expect(page.getByTestId('Palette-place')).toHaveText('The new ingredient goes after #3. Search Models');
        await field.fill('strat opt');
        await expect(page.getByRole('option').first()).toContainText('Set Optimization Strategy');
        await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
        await field.fill('opti');
        await expect(page.getByRole('option', { name: /^Optimize/ })).toContainText('Replaces each input model');
        await field.press('ArrowUp');       // the last one: a command
        await expect(page.getByRole('option', { name: /^Options/ })).toHaveAttribute('aria-selected', 'true');
        await field.press('Enter');
        await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible();
        await page.keyboard.press('Escape');
        await page.keyboard.press('ControlOrMeta+k');
        await expect(field).toHaveValue('');
        await page.keyboard.press('Escape');
        await expect(field).toHaveCount(0);
        await expect(names(page)).toHaveCount(3);
        await expect(page.getByTestId('InputPanel').locator('.cm-content')).toHaveText('a.');
    });

    test("Ctrl K adds after the ingredient in use, and twice above it", async ({ page }) => {
        await open(page);
        const place = page.getByTestId('Palette-place'), field = page.getByTestId('Palette-search');
        await page.getByTestId('Operation').first().locator('.cm-content').click();
        await page.keyboard.press('ControlOrMeta+k');
        await expect(place).toHaveText('The new ingredient goes after #1. Search Models');
        await page.keyboard.press('ControlOrMeta+k');
        await expect(place).toHaveText('The new ingredient goes above #1. Search Models');
        await page.getByTestId('Palette-side').click();
        await expect(place).toHaveText('The new ingredient goes after #1. Search Models');
        await field.fill('nop');
        await field.press('Enter');
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Nop/, /#3/, /#4/]);
        // the new one is in use now
        await page.keyboard.press('ControlOrMeta+k');
        await expect(place).toHaveText('The new ingredient goes after #2. Nop');
        await page.keyboard.press('ControlOrMeta+k');
        await field.fill('unique');
        await field.press('Enter');
        await expect(names(page)).toHaveText([/#1. Search Models/, /#2. Unique/, /#3. Nop/, /#4/, /#5/]);
    });

    test("who uses an ingredient without title bar adds at the end, unless it is selected", async ({ page }) => {
        const text = { ...common, hide_header: true, content: 'read me', predicate: 'text' };
        await open(page, { recipe: [{ id: 'text', operation: 'Encode', options: text }, ...recipe] });
        const place = page.getByTestId('Palette-place'), editor = page.locator('.cm-content', { hasText: 'read me' });
        await editor.click();
        await page.keyboard.press('ControlOrMeta+k');
        await expect(place).toHaveText('The new ingredient goes after #4. Search Models');
        await page.keyboard.press('Escape');
        await expect(place).toHaveCount(0);
        await editor.click();
        await page.keyboard.press('Escape');
        await expect(page.locator('.ingredient-selected')).toHaveCount(1);
        await page.keyboard.press('ControlOrMeta+k');
        await expect(place).toHaveText('The new ingredient goes after #1. Encode');
    });

    test("Esc F goes to the field that finds an operation", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 800 });   // in a narrow list, the key is not shown
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search');
        await page.getByTestId('InputPanel').locator('.cm-content').click();
        await page.keyboard.press('Escape');
        await page.keyboard.press('f');
        await expect(filter).toBeFocused();
        await filter.blur();
        await page.getByText('Esc F').click();
        await expect(filter).toBeFocused();
    });

    test("Tab goes from that field to the recipe: to the ingredient just added, or the last one in use", async ({ page }) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search'), selected = page.locator('.ingredient-selected');
        const hints = page.getByTestId(/^ShortcutHints/);
        await page.getByTestId('Operation').nth(1).locator('.cm-content').click();
        await filter.click();
        await expect(hints.filter({ hasText: 'go to the recipe' }).first()).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(page.getByTestId('Operation').nth(1).locator('.cm-content')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(selected).toContainText('#2. Search Models');
        await filter.click();
        await page.keyboard.type('Union');
        await page.keyboard.press('Enter');
        await expect(names(page)).toHaveCount(4);
        await expect(hints.filter({ hasText: 'edit the new ingredient' }).first()).toContainText('Tab');
        await page.keyboard.press('Tab');
        const added = page.getByTestId('Operation').filter({ has: page.getByRole('heading', { name: /Union/ }) }).locator('.cm-content');
        await expect(added).toBeFocused();
        await page.keyboard.type('d.');
        await expect(added).toHaveText('d.');
    });

    test("in an empty recipe, Tab goes to the list", async ({ page }) => {
        await open(page, { recipe: [] });
        await page.getByTestId('OperationsDetail-search').click();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: 'Groups', exact: true })).toBeFocused();
    });

    test("a recipe that cannot be edited has commands only", async ({ page }) => {
        await open(page, { readonly_ingredients: true });
        await expect(page.getByTestId('IngredientGap')).toHaveCount(0);
        await page.keyboard.press('ControlOrMeta+k');
        await expect(page.getByTestId('Palette-search')).toBeFocused();
        await expect(page.getByTestId('Palette-place')).toHaveCount(0);
        await expect(page.getByRole('option', { name: /^Copy link/ })).toBeVisible();
    });

    test("the line of the interceptor is joined to the list, and can be reached when it is far", async ({ page }) => {
        const fillers = [4, 5, 6, 7, 8].map(id => search(`${id}`, ''));
        await open(page, { recipe: [...recipe, ...fillers, { id: 'x', operation: 'Interceptor', options: common }, search('9', '')] });
        const line = page.getByTestId('Interceptor');
        await expect(line).not.toBeInViewport();
        const go = page.getByTestId('Interceptor-go');
        await expect(go).toHaveText('New ingredients go after #8. Search Models');
        await go.click();
        await expect(line).toBeInViewport();
        await expect(go).toHaveCount(0);

        // the dashed line stays in the space between the columns, on the left of the ingredients
        const end_of = async () => {
            const path = await page.getByTestId('InterceptorWire').locator('path').getAttribute('d');
            const [x, y] = path.match(/([\d.]+) H([\d.]+)$/).slice(1).map(Number).reverse();
            const the_line = await line.boundingBox();
            return [Math.abs(x - the_line.x), Math.abs(y - (the_line.y + the_line.height / 2))];
        };
        await expect.poll(async () => Math.max(...await end_of())).toBeLessThan(3);
    });

    test("where the recipe stops is reported when it is out of view, at the top or at the bottom", async ({ page }) => {
        const fillers = [4, 5, 6, 7, 8].map(id => search(`${id}`, ''));
        const interceptor = { id: 'x', operation: 'Interceptor', options: common };
        await page.setViewportSize({ width: 1000, height: 700 });
        await open(page, { recipe: [...recipe, ...fillers, search('9', '', { stop: true }), interceptor, search('10', '', { stop: true }), ...fillers.map(({ options }, i) => search(`${20 + i}`, '', options))] });
        const line = page.getByTestId('RecipePanel-stop').first();
        const go = page.getByTestId('RecipePanel-stop-go');
        await expect(go).toHaveText('Recipe stops at #9');      // the first one

        // not over the button of the interceptor
        const box = await go.boundingBox(), other = await page.getByTestId('Interceptor-go').boundingBox();
        expect(box.y >= other.y + other.height || other.y >= box.y + box.height).toBe(true);
        expect(box.y).toBeGreaterThan(350);

        await go.click();
        await expect(line).toBeInViewport();
        await expect(go).toHaveCount(0);

        await page.locator('#recipe_ingredients > *').last().scrollIntoViewIfNeeded();
        await expect(go).toBeVisible();
        expect((await go.boundingBox()).y).toBeLessThan(200);
        await go.click();
        await expect(line).toBeInViewport();
    });

    test("in a page the interceptor is not shown", async ({ page }) => {
        await open(page, { recipe: [recipe[0], { id: 'x', operation: 'Interceptor', options: common }], show_ingredient_headers: false });
        await expect(page.getByTestId('SearchModels-rules').first()).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('Interceptor')).toHaveCount(0);
        await expect(page.getByTestId('InterceptorWire')).toHaveCount(0);
    });
});
