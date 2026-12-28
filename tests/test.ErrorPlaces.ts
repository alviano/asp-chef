import { expect, type Page, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

// the real editors, not the textareas of the other tests
const OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 160 };
const SEARCH = { ...OPTIONS, number: 1, raises: true, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false };

async function open(page: Page, input: string, recipe: [string, Record<string, unknown>][]) {
    await page.addInitScript(() => {
        localStorage.setItem('privacy-policy', 'accepted');
        localStorage.setItem('tour', 'done');
        localStorage.setItem('news', '2');
    });
    const json = { version: 2, input: [input], encode_input: false, decode_output: true,
        recipe: recipe.map(([operation, options], i) => ({ id: `i${i}`, operation, options })) };
    await page.goto(`/#${compress(json)}%21`);
    await expect(page.getByTestId('Operation')).toHaveCount(recipe.filter(([operation]) => operation !== 'Interceptor').length, { timeout: 15000 });
}

const selected = (page: Page) => page.evaluate(() => getSelection()?.toString());

test.describe('Places of errors', () => {
    test.describe.configure({ mode: 'parallel' });

    test('the line is that of the ingredient; it is marked until the text changes', async ({ page }) => {
        await open(page, 'n(1). n(2). n(3).', [['Search Models', { ...SEARCH, rules: '{a; b}.\nc :- d e.' }]]);
        const ingredient = page.getByTestId('Operation').first();
        await expect(ingredient).toContainText('Line 2, column 8:', { timeout: 15000 });
        await expect(ingredient).toContainText('but got `e`');
        await expect(ingredient.locator('.error-line')).toHaveText('c :- d e.');
        await expect(ingredient.locator('.error-mark')).toHaveText('e');
        await ingredient.getByRole('button', { name: 'Go to line 2' }).click();
        await expect.poll(() => selected(page)).toBe('e');
        await page.keyboard.type('. e');
        await expect(ingredient.locator('.error-line')).toHaveCount(0);
        await expect(ingredient.getByRole('heading', { name: 'Errors' })).toHaveCount(0, { timeout: 15000 });
        await expect(page.getByTestId('OutputPanel')).toContainText('n(3)');
    });

    for (const interceptor of [false, true]) {
        test(`an error of what is being typed does not move the page${interceptor ? ', with the line of new ingredients below' : ''}`, async ({ page }) => {
            const next: [string, Record<string, unknown>][] = interceptor ? [['Interceptor', OPTIONS]] : [];
            await open(page, 'n(1).', [['Search Models', { ...SEARCH, rules: 'a.' }], ...next, ['Search Models', { ...SEARCH, rules: 'z.' }]]);
            const atoms = page.getByTestId('OutputPanel').locator('.atoms'), ingredient = page.getByTestId('Operation').first();
            await expect(atoms).toContainText('z.', { timeout: 15000 });
            const quiet = page.getByTestId('QuietError'), heading = ingredient.getByRole('heading', { name: 'Errors' });
            await ingredient.locator('.cm-content').click();
            await page.keyboard.press('Control+End');
            // the heights of the ingredient at every frame
            await page.evaluate(() => {
                const element = document.querySelector('[data-testid="Operation"]')!, seen = (window as any).heights = new Set<number>();
                const look = () => { seen.add(Math.round(element.getBoundingClientRect().height)); requestAnimationFrame(look); };
                look();
            });
            for (const text of [' b :- ', 'c ', 'd']) {
                await page.keyboard.type(text);
                await expect(quiet).toContainText('Line 1: ', { timeout: 15000 });
                await page.waitForTimeout(1000);
            }
            await expect(heading).toHaveCount(0);
            await expect(ingredient.locator('.error-line')).toHaveCount(1);
            await page.screenshot({ path: `test-results/quiet-error${interceptor ? '-interceptor' : ''}.png` });
            const heights = await page.evaluate(() => [...(window as any).heights]);
            expect(heights).toHaveLength(interceptor ? 2 : 1);      // only there, a line is added once

            await quiet.click();
            await expect(heading).toBeVisible();
            await expect(ingredient.locator('.cm-content')).toBeFocused();
            await page.keyboard.type('d');
            await page.waitForTimeout(1000);
            await expect(heading).toBeVisible();
            await ingredient.getByRole('button', { name: 'Hide' }).click();
            await expect(quiet).toBeVisible();
            await ingredient.locator('.cm-content').click();
            await page.keyboard.press('Control+End');
            for (let i = 0; i < 4; i++) {
                await page.keyboard.press('Backspace');
            }
            await page.keyboard.type('.');
            await expect(quiet).toHaveCount(0, { timeout: 15000 });
        });
    }

    test('the selection is visible on a line with an error', async ({ page }) => {
        await open(page, 'n(1).', [['Search Models', { ...SEARCH, rules: '{a; b}.\nc :- d e.' }]]);
        const line = page.getByTestId('Operation').first().locator('.error-line');
        await expect(line).toHaveText('c :- d e.', { timeout: 15000 });
        // the selection is drawn below the text: the background of the line must let it be seen
        const alpha = await line.evaluate(element => {
            const context = document.createElement('canvas').getContext('2d')!;
            context.fillStyle = getComputedStyle(element).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            return context.getImageData(0, 0, 1, 1).data[3];
        });
        expect(alpha).toBeGreaterThan(0);
        expect(alpha).toBeLessThan(128);
    });

    test('an error in a program encoded above is there', async ({ page }) => {
        await open(page, 'n(1).', [
            ['Encode', { ...OPTIONS, predicate: '__base64__', language: '', content: 'a(1).\nb(X) :- a(X)\nc(1).' }],
            ['Search Models', { ...SEARCH, rules: 'd.' }],
        ]);
        const [encode, search] = [page.getByTestId('Operation').nth(0), page.getByTestId('Operation').nth(1)];
        await expect(search).toContainText('#1. Encode, line 3, column 1:', { timeout: 15000 });
        await expect(search).toContainText('Hint: is the final `.` missing in #1. Encode, line 2?');
        await expect(encode.locator('.error-line')).toHaveText('b(X) :- a(X)');
        await search.getByRole('button', { name: 'Go to #1. Encode, line 2' }).click();
        await expect(encode.locator('.cm-content')).toBeFocused();
        await page.keyboard.type('.');
        await expect(page.getByTestId('OutputPanel')).toContainText('b(1)', { timeout: 15000 });
    });

    test('an error in the input', async ({ page }) => {
        await open(page, 'a.\nb(1) c.', []);
        const output = page.getByTestId('OutputPanel');
        // what is visible, not the text for the tests
        await expect(output.locator('.models .error')).toContainText('The input, line 2, column 6:', { timeout: 15000 });
        await expect(page.getByRole('button', { name: '1 error in the input' })).toBeVisible();
        await output.getByRole('button', { name: 'Go to the input, line 2' }).click();
        await expect.poll(() => selected(page)).toBe('c');
        await page.keyboard.type('. d');
        await expect(output).toContainText('d.', { timeout: 15000 });
        await expect(output.getByTestId('ErrorPlaces')).toHaveCount(0);
    });

    test('an error in a query of Markdown', async ({ page }) => {
        await open(page, 'n(1).', [
            ['Encode', { ...OPTIONS, predicate: '__base64__', language: '', content: '# Title\n\nHello {{ #show X : n(X, }}' }],
            ['Markdown', { ...OPTIONS, predicate: '__base64__' }],
        ]);
        const markdown = page.getByTestId('Operation').nth(1);
        await expect(markdown).toContainText('#1. Encode, line 3', { timeout: 15000 });
        await markdown.getByRole('button', { name: 'Go to #1. Encode, line 3' }).click();
        await expect(page.getByTestId('Operation').nth(0).locator('.cm-content')).toBeFocused();
    });

    test('an error in Lua', async ({ page }) => {
        await open(page, 'n(1).', [['Search Models', { ...SEARCH, rules: 'q.\n#script (lua)\nfunction f(x)\n  return nil + 1\nend\n#end.\np(@f(1)).' }]]);
        const ingredient = page.getByTestId('Operation').first();
        await expect(ingredient).toContainText('Line 4, column 3:', { timeout: 15000 });
        await expect(ingredient).toContainText('attempt to perform arithmetic on a nil value');
        await expect(ingredient.locator('.error-mark')).toHaveText('return nil + 1');
    });

    test('a warning is one line, that opens, until the rules change', async ({ page }) => {
        await open(page, 'n(1).', [['Search Models', { ...SEARCH, rules: 'a.\nb(@f(1)).' }]]);
        const ingredient = page.getByTestId('Operation').first();
        const warning = ingredient.getByTestId('ClingoWarnings');
        await expect(warning.locator('summary')).toHaveText('Warning: function not found `@f/1`', { timeout: 15000 });
        await expect(ingredient.getByRole('heading', { name: 'Errors' })).toHaveCount(0);
        await expect(ingredient.locator('.error-line')).toHaveCount(0);
        await warning.locator('summary').click();
        await warning.getByRole('button', { name: 'Go to line 2' }).click();
        await expect.poll(() => selected(page)).toBe('@f(1)');
        await page.keyboard.type('1');
        await expect(warning).toHaveCount(0, { timeout: 15000 });
        await expect(page.getByTestId('OutputPanel')).toContainText('b(1)');
    });

    test('a warning of a query that is expanded in what is shown', async ({ page }) => {
        await open(page, 'n(1).', [
            ['Encode', { ...OPTIONS, predicate: '__base64__', language: '', content: 'Hello {{ #show X + c : n(X). }}' }],
            ['Markdown', { ...OPTIONS, predicate: '__base64__' }],
        ]);
        await expect(page.getByTestId('Operation').nth(1).getByTestId('ClingoWarnings')).toContainText('operation undefined: X+c', { timeout: 15000 });
    });

    test('an error stops the recipe, or not: buttons on the ingredient, and in the output', async ({ page }) => {
        await open(page, 'a. § b.', [['Search Models', { ...SEARCH, rules: ':- a.' }], ['Search Models', { ...SEARCH, rules: 'c.' }]]);
        const [first, second] = [page.getByTestId('Operation').nth(0), page.getByTestId('Operation').nth(1)];
        const output = page.getByTestId('OutputPanel');
        await expect(output.locator('.models .error')).toContainText('Stopped at #1. Search Models', { timeout: 15000 });
        await expect(second).toContainText('Not run');
        await expect(output.getByRole('button', { name: 'Go to #1. Search Models' })).toBeVisible();

        await first.getByRole('button', { name: 'Go on without the models that failed' }).click();
        await expect(output.locator('.atoms')).toHaveText(/^b\.\s*c\.\s*$/, { timeout: 15000 });
        await expect(second).not.toContainText('Not run');
        await expect(first).toContainText('Expecting 1 models, found 0');
        await expect(first).toContainText('Goes on if it fails');

        await first.getByTestId('IngredientHeader-menu').click();
        await page.getByRole('menuitemcheckbox', { name: 'Go on if it fails' }).click();
        await expect(output.locator('.models .error')).toContainText('Stopped at #1. Search Models', { timeout: 15000 });
    });

    test('an error of what is shown does not stop the recipe', async ({ page }) => {
        await open(page, '', [
            ['Encode', { ...OPTIONS, predicate: '__chart__', language: '', content: '{ wrong' }],
            ['Chart.js', { ...OPTIONS, predicate: '__chart__', multistage: false, echo: false }],
            ['Search Models', { ...SEARCH, rules: 'c.' }],
        ]);
        await expect(page.getByTestId('Operation').nth(1).getByRole('heading', { name: 'Errors' })).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toHaveText(/^c\.\s*$/);
        await expect(page.getByTestId('Operation').nth(2)).not.toContainText('Not run');
    });

    test('an error in the JSON of a chart is in the ingredient with the JSON, also with queries', async ({ page }) => {
        const content = '{\n  type: "bar",\n  data: {\n    labels: [{{= X : n(X) }}],\n    datasets: [{data: [1, 2}]\n  }\n}';
        await open(page, 'n(1). n(2).', [
            ['Encode', { ...OPTIONS, predicate: '__chart__', language: '', content }],
            ['Chart.js', { ...OPTIONS, predicate: '__chart__', multistage: false, echo: false }],
        ]);
        const [encode, chart] = [page.getByTestId('Operation').nth(0), page.getByTestId('Operation').nth(1)];
        await expect(chart).toContainText('#1. Encode, line 5, column 28:', { timeout: 15000 });
        await expect(chart).toContainText('expected `]` but got `}`');
        await expect(encode.locator('.error-line')).toHaveText('    datasets: [{data: [1, 2}]');
        await chart.getByRole('button', { name: 'Go to #1. Encode, line 5' }).click();
        await expect.poll(() => selected(page)).toBe('}');
        await page.keyboard.type(']}');
        await expect(chart.getByRole('heading', { name: 'Errors' })).toHaveCount(0, { timeout: 15000 });
    });

    test('an error in a MiniZinc model', async ({ page }) => {
        await open(page, '', [['MiniZinc', { ...OPTIONS, model: 'var 1..3: x;\nconstraint x > ;', number: 1, raises: true,
            decode_predicate: '__base64__', input_predicate: '__input__', output_predicate: '__output__', echo: false }]]);
        const ingredient = page.getByTestId('Operation').first();
        await expect(ingredient).toContainText('Line 2, column 16:', { timeout: 30000 });
        await expect(ingredient.locator('.error-line')).toHaveText('constraint x > ;');
        await expect(ingredient.getByRole('button', { name: 'Go to line 2' })).toBeVisible();
    });
});
