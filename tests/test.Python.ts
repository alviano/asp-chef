import { expect, type Page, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

const OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 200, options: {} };
const LOADED = { timeout: 60000 };      // Python comes from its CDN

const link = (...codes: string[]) => compress({ version: 2, input: ['a.'],
    recipe: codes.map((code, i) => ({ id: `py-${i}`, operation: '@preview/Python', options: { ...OPTIONS, code } })) }) + '%21';

async function headless(page: Page, ...codes: string[]) {
    await page.goto(`/headless#${link(...codes)}`);
    return page.getByTestId('Headless-output');
}

test.describe('Python', () => {
    test.describe.configure({ mode: 'parallel', timeout: 90000 });

    test('the code transforms the models, also with a library', async ({ page }) => {
        const output = await headless(page, 'return [[*model, {"str": "b"}] for model in input]',
            'import networkx as nx\nreturn [[{"str": f"n({len(nx.path_graph(len(model)))})"}] for model in input]');
        await expect(output).toHaveText('n(2).', LOADED);
    });

    test('it has no access to the page', async ({ page }) => {
        const output = await headless(page, 'import js\nnames = "document localStorage sessionStorage indexedDB caches BroadcastChannel Worker SharedWorker".split()\n' +
            'found = [name for name in names if hasattr(js, name)] + [name for name in ["createObjectURL"] if hasattr(js.URL, name)]\n' +
            'found += [name for name in ["serviceWorker", "storage"] if hasattr(js.navigator, name)]\nreturn [[{"str": f\'has("{" ".join(found)}")\'}]]');
        await expect(output).toHaveText('has("").', LOADED);
    });

    test('nothing of a recipe is there for the next one', async ({ page }) => {
        const code = 'import json\nseen = hasattr(json, "mark")\nif options != "DESCRIBE": json.mark = 1\nreturn [[{"str": f\'seen("{seen}",NAME)\'}]]';
        await page.goto(`/#${link(code.replace('NAME', 'first'))}`);
        const output = page.getByTestId('OutputPanel');
        await expect(output).toContainText('seen("False",first)', LOADED);
        // the ingredients have the same ids
        await page.evaluate(hash => { location.hash = hash; }, link(code.replace('NAME', 'second')));
        await page.locator('body').press('r');
        await expect(output).toContainText('seen("False",second)', LOADED);
    });

    test('the options are shown and used; the error is marked in the code', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('tour', 'done');
            localStorage.setItem('news', '2');
        });
        await page.goto(`/#${link('if options == "DESCRIBE":\n    return {"name": "N", "options": ["Factor|number|n|10"]}\n' +
            'x = 100 // int(options["Factor"])\nreturn [[{"str": f"x({x})"}]]')}`);
        const factor = page.getByPlaceholder('n', { exact: true });
        await expect(factor).toHaveValue('10', LOADED);
        await expect(page.getByTestId('OutputPanel')).toContainText('x(10)', { timeout: 15000 });
        await factor.fill('0');
        const ingredient = page.getByTestId('Operation').first();
        await expect(ingredient).toContainText('Line 3, column 5:', { timeout: 15000 });
        await expect(ingredient).toContainText('ZeroDivisionError');
        await expect(ingredient.locator('.error-line')).toHaveText('x = 100 // int(options["Factor"])');
        await factor.fill('5');
        await expect(page.getByTestId('OutputPanel')).toContainText('x(20)', { timeout: 15000 });
    });

    test('code without end is stopped when the recipe changes', async ({ page }) => {
        const loop = 'if options == "DESCRIBE":\n    return ["Loop|text|loop|yes"]\nwhile options["Loop"] == "yes": pass\nreturn [[{"str": "done"}]]';
        await page.goto(`/#${link(loop)}`);
        await page.getByPlaceholder('loop', { exact: true }).fill('no', LOADED);
        await expect(page.getByTestId('OutputPanel')).toContainText('done', { timeout: 30000 });
    });
});
