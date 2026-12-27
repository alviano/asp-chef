import {expect, test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compress} from 'dumbo-svelte/compress';

/*
 * Names for screen readers, structure and contrast of the colors of the pages, checked by axe (WCAG 2.1 A and AA).
 */

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const recipe = [
    { id: '1', operation: 'Search Models', options: { ...common, rules: 'b.', number: 1, raises: true,
        input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false } },
    { id: '2', operation: 'Table', options: common },
    { id: '4', operation: 'Unique', options: { ...common, ignored_predicates: [] } },
    { id: '5', operation: 'Set Configuration', options: { ...common, value: 'auto' } },
    { id: '6', operation: 'Select Model', options: { ...common, model_index: 1 } },
    { id: '3', operation: '@preview/@LLMs/Local AI Assistant', options: common },
    { id: '7', operation: '@preview/@LLMs/Remote AI Assistant', options: { ...common, server: 'https://llm.test', server_type: 'OpenAI', model: 'm' } },
    { id: '8', operation: '@LLMs/MCP AI Assistant', options: common },
];

for (const colorScheme of ['light', 'dark'] as const) {
for (const [name, path] of Object.entries({
    'home page': `/#${compress({ version: 1, input: ['a.'], recipe })}%21`,
    'phone': `/#${compress({ version: 2, input: ['a.'], recipe })}%21`,
    'tour': '/?tour',
    'menu': '/',
    'palette': '/',
    'share': '/',
    'privacy policy': '/privacy-policy',
    'documentation': '/docs',
})) {
    test(`Accessibility of the ${name}${colorScheme === 'dark' ? ' (dark)' : ''}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        if (name === 'phone') {
            await page.setViewportSize({ width: 390, height: 800 });
        }
        await page.goto(path);
        if (name === 'phone') {
            await expect(page.getByTestId('PhoneBar')).toBeVisible({ timeout: 15000 });
            await expect(page.getByTestId('Operation').first()).toBeVisible();
        } else if (name === 'home page') {
            await expect(page.getByTestId('SearchModels-rules')).toBeVisible({ timeout: 15000 });
            await page.getByTestId('Options-toggle').first().click();     // also the list of options
            await expect(page.locator('.cm-content').first()).toBeVisible();
        } else if (name === 'share') {
            await page.getByRole('button', { name: 'Accept and close' }).click();
            await page.keyboard.press('Escape');
            await page.getByRole('button', { name: 'Share the recipe' }).click();
            await page.getByText('A page', { exact: true }).click();
        } else if (name === 'palette') {
            await page.getByRole('button', { name: 'Accept and close' }).click();
            await expect(page.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
            await page.keyboard.press('Escape');
            await page.keyboard.press('ControlOrMeta+k');
            await expect(page.getByRole('option').first()).toBeVisible();
            await page.waitForTimeout(500);
        } else if (name === 'menu') {
            await page.getByRole('button', { name: 'Accept and close' }).click();
            await page.getByRole('button', { name: 'Recipe menu' }).click({ timeout: 15000 });
            await page.waitForTimeout(500);
        } else if (name === 'tour') {
            await expect(page.getByTestId('Tour')).toBeVisible({ timeout: 15000 });
            await page.waitForTimeout(500);
        } else {
            await expect(page.locator('h1, h2, h3').first()).toBeVisible({ timeout: 15000 });
        }
        await page.evaluate(AXE);
        const problems = await page.evaluate(async () => {
            const { violations } = await (window as unknown as { axe: typeof import('axe-core') }).axe.run({
                // fainter by choice, to not be taken for a program; the same words are the name of the editor for screen readers
                exclude: ['.cm-placeholder'],
            }, {
                runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
            });
            return violations.flatMap(({ id, nodes }) => nodes.map(node => `${id}: ${node.html.slice(0, 200)}`));
        });
        expect(problems).toEqual([]);
    });
}
}
