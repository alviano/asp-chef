import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

/*
 * Problems and suggestions go to GitHub, as issues that the user completes there.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const search = (rules: string) => ({ id: 'S', operation: 'Search Models', options: { ...common, rules, number: 1, raises: false,
    input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false } });

async function open(page, rules: string) {
    await page.context().route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
    await page.goto(`/#${compress({ version: 2, input: ['secret_input.'], recipe: [search(rules)] })}%21`);
    await page.getByTestId('TopBar-menu').click();
    await page.getByRole('menuitem', { name: 'Report or suggest' }).click();
    await expect(page.getByTestId('Report-text')).toBeFocused();
}

async function go(page) {
    const popup = page.waitForEvent('popup');
    await page.getByTestId('Report-go').click();
    const opened = await popup;
    await opened.waitForURL('https://github.com/**');
    await expect(page.getByTestId('Report-text')).toHaveCount(0);
    return new URL(opened.url()).searchParams;
}

test.describe('Report or suggest', () => {
    test('opens a new issue, without the recipe', async ({ page }) => {
        await open(page, 'a.');
        await expect(page.getByTestId('Report-go')).toBeDisabled();
        await page.getByLabel('A suggestion').check();
        await page.getByTestId('Report-text').fill('More colors\nPlease.');
        const issue = await go(page);
        expect(issue.get('title')).toBe('More colors');
        expect(issue.get('body')).toMatch(/^More colors\nPlease\.\n\n---\nSuggestion from ASP Chef \d\S+ \(\w+\)$/);
        expect(issue.get('body')).not.toContain('#');
    });

    test('adds the recipe and its errors if the user wants', async ({ page }) => {
        await open(page, 'a :- b(');
        await page.getByTestId('Report-text').fill('An error');
        await page.getByLabel('Add this recipe, with its input and its errors').check();
        const issue = await go(page);
        expect(issue.get('body')).toContain('#1. Search Models: ');
        expect(issue.get('body')).toMatch(/\*\*Recipe\*\*\n\nhttp\S+\/#\S+/);
    });
});
