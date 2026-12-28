import {expect, test, type Page} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

// What the page says when nothing is found: no operation with that name, or no models
const common = {stop: false, apply: true, show: true, readonly: false, hide_header: false};
const rules = (id: string, text: string) => ({id, operation: 'Search Models', options: {...common, rules: text, height: 100, number: 1}});

async function open(page: Page, recipe: object[] = []) {
    await page.addInitScript(() => {
        localStorage.setItem('privacy-policy', 'accepted');
        localStorage.setItem('tour', 'done');
        localStorage.setItem('operations-order', 'name');
    });
    await page.goto(recipe.length ? `/#${compress({version: 2, input: ['a.'], recipe})}%21` : '/');
    await page.getByTestId('OperationsDetail-search').waitFor({timeout: 30000});
}

test.describe('Finding', () => {
    test('the list proposes operations for other words and for typos', async ({page}) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search'), none = page.getByTestId('OperationsList-none');
        const buttons = page.getByTestId('OperationsPanel-list').locator('.operation-button');
        await filter.fill('chart');
        await expect(buttons.first()).toContainText('Chart');
        await expect(none).toHaveCount(0);

        await filter.fill('plot');
        await expect(none).toContainText('No operation has this name. Maybe:');
        await expect(buttons.first()).toContainText('Chart.js');

        await filter.fill('serch');
        await expect(buttons.first()).toContainText('Search Models');
        await filter.press('Enter');
        await expect(page.getByTestId('Operation').locator('.ingredient-header')).toContainText('Search Models');

        await filter.fill('zzzzzz');
        await expect(buttons).toHaveCount(0);
        await none.getByRole('button', {name: 'Show all'}).click();
        await expect(filter).toHaveValue('');
        await expect(none).toHaveCount(0);
        expect(await buttons.count()).toBeGreaterThan(50);
    });

    test('the operation with the name typed is the first one, also if others have it inside', async ({page}) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search');
        const buttons = page.getByTestId('OperationsPanel-list').locator('.operation-button');
        for (const name of ['Table', 'union', 'Intersection', 'npm', 'Encode']) {
            await filter.fill(name);
            await expect(buttons.first()).toHaveText(new RegExp(`^\\s*${name}\\s*(\\[.*)?$`, 'i'));
        }
        await filter.fill('^Meta .* Models$');      // regular expressions still work
        await expect(buttons).toHaveCount(4);
        await filter.fill('Table');
        await filter.press('Enter');
        await expect(page.getByTestId('Operation').locator('.ingredient-header')).toContainText('Table');
        await expect(page.getByTestId('Operation').locator('.ingredient-header')).not.toContainText('Meta');
    });

    test('before the first result, the output says that the recipe is baking', async ({page}) => {
        let release = () => {};
        const released = new Promise<void>(resolve => { release = resolve; });
        await page.route(/clingo.*\.wasm/, async route => { await released; await route.continue(); });
        await open(page, [rules('one', 'b.')]);
        const output = page.getByTestId('OutputPanel');
        await expect(output.getByTestId('OutputPanel-baking')).toBeVisible();
        await expect(output).not.toContainText('NO MODELS');
        await expect(output).not.toContainText('0 models');
        release();
        await expect(output.getByTestId('OutputPanel-baking')).toHaveCount(0, {timeout: 30000});
        await expect(output).toContainText('1 model');
    });

    test('Ctrl K too', async ({page}) => {
        await open(page);
        await page.keyboard.press('Control+k');
        const search = page.getByTestId('Palette-search'), related = page.getByTestId('Palette-related');
        await search.fill('minimize');
        await expect(related).toBeVisible();
        await expect(page.getByRole('option').first()).toContainText('Optimize');
        await search.fill('optimize');
        await expect(related).toHaveCount(0);
        await search.fill('zzzzzz');
        await expect(page.getByText('Nothing found.')).toBeVisible();
    });

    test('without models, the output says which ingredient gave none', async ({page}) => {
        await open(page, [rules('one', 'b.'), rules('two', ':- not foo.'), rules('three', 'c.')]);
        const note = page.getByTestId('OutputPanel-emptied-by');
        await expect(note).toContainText('have no stable model', {timeout: 30000});
        await expect(note.getByRole('button')).toHaveText('Go to #2. Search Models');
        await expect(page.getByTestId('OutputPanel-textarea').locator('pre.d-test')).toHaveText('');
    });

    test('the hint of an error is after all of it, and is not cut', async ({page}) => {
        await page.setViewportSize({width: 1000, height: 800});
        await open(page, [rules('one', 'p(X) :- not q(X).')]);
        const hint = page.getByTestId('Operation').locator('.error-hint');
        await expect(hint).toContainText('Hint: each variable', {timeout: 30000});
        expect(await hint.evaluate(node => node.parentElement!.textContent)).toMatch(/unsafe:\s+X\nHint: [^\n]*$/);
        expect(await hint.evaluate(node => node.parentElement!.scrollWidth - node.parentElement!.clientWidth)).toBeLessThanOrEqual(0);
    });
});
