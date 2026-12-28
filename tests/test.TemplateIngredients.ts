import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

test.describe("Ingredients on templates, without a server", () => {
    test.beforeEach(async ({ page }) => {
        await page.route('http://localhost:8000/**', route => route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('tour', 'done');
            localStorage.setItem('news', '2');
        });
    });

    const open_link = async (page, input: string, recipe: [string, Record<string, unknown>][]) => {
        const options = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
        const json = { version: 2, input: [input], encode_input: false, decode_output: true,
            recipe: recipe.map(([operation, extra], i) => ({ id: `i${i}`, operation, options: { ...options, ...extra } })) };
        await page.goto(`/#${compress(json)}%21`);
        await expect(page.getByTestId('Operation')).toHaveCount(recipe.length, { timeout: 15000 });
    };
    const MINE = '__template__("mine"). __doc__("Doubles the values."). double(2*X) :- value(X). __end__.';
    const SEARCH = { rules: '#show even/1.', number: 1, raises: true, input_as_constraints: false, decode_predicate: '__program__', echo_encoded_content: false, height: 100 };

    test("Apply Template Helper lists them, and those of the recipe", async ({ page }) => {
        await open_link(page, 'num(1). num(4).', [
            ['Encode', { predicate: '__program__', content: MINE, height: 100 }],
            ['@dumbo/Apply Template Helper', { template_name: '', predicate_mapping: [], output_predicate: '__program__', custom_template_input_predicate: '__program__', filter: 'closure' }],
            ['Search Models', SEARCH],
        ]);
        const helper = page.getByTestId('Operation').nth(1);
        await expect(helper.getByText('@dumbo/transitive closure', { exact: true })).toBeVisible();
        await expect(helper.getByText('@dumbo/reachable nodes', { exact: true })).toHaveCount(0);
        await helper.getByLabel('mine', { exact: true }).check();
        await expect(helper).toContainText('Doubles the values.');
        await helper.getByTestId('new_name').nth(0).fill('even');
        await helper.getByTestId('new_name').nth(1).fill('num');
        await expect(page.getByTestId('OutputPanel')).toContainText('even(8)', { timeout: 15000 });
        await helper.getByLabel('@dumbo/transitive closure', { exact: true }).check();
        await expect(helper).toContainText('closure/2');
        await helper.getByRole('button', { name: 'Remove predicates not in the template' }).click();
        await expect(helper.getByTestId('new_name')).toHaveCount(2);
    });

    test("Template Documentation shows them, and those of the recipe", async ({ page }) => {
        await open_link(page, 'a.', [
            ['Encode', { predicate: 'lib', content: MINE, height: 100 }],
            ['@dumbo/Template Documentation', { height: 500, filter: 'reachable nodes$', show_rules: true, output_predicate: '', custom_template_input_predicate: 'lib' }],
        ]);
        const documentation = page.getByTestId('Documentation-content');
        await expect(documentation).toContainText('Compute the nodes reached from the node(s) in start/1.', { timeout: 15000 });
        await expect(documentation).toContainText('reach(X) :- start(X).');
        await expect(documentation).toContainText('Doubles the values.');
        await expect(documentation).toContainText('double(2*X) :- value(X).');
    });
});
