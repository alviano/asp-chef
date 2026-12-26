import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';
import { Base64 } from 'js-base64';

const survey = (configuration: object) => `__survey__("${Base64.encode(JSON.stringify(configuration))}").`;
const ADA = `__output__("${Base64.encode('{"q":"Ada"}')}")`;
const ask = (title: string, more = {}) => survey({ elements: [{ type: 'text', name: 'q', title }], ...more });

async function open(page, input: string[], options = {}, operation = 'SurveyJS') {
    await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
    const recipe = [{ id: 'id-0', operation, options: {
        stop: false, apply: true, show: true, readonly: false, predicate: '__survey__', output_predicate: '__output__',
        multistage: false, echo: false, show_model_index: false, data: [], ...options } }];
    await page.goto(`/#${compress({ version: 1, input, recipe })}%21`);
}

const form = (page, title: string) => page.locator('.survey-container').filter({ hasText: title }).getByRole('textbox');
const output = page => page.getByTestId('OutputPanel-textarea');
const press = (page, name: string, nth = 0) => page.getByRole('button', { name, exact: true }).nth(nth).click();

async function answer(page, title: string, text: string) {
    await expect(form(page, title)).toBeVisible({ timeout: 15000 });
    await form(page, title).fill(text);
    await form(page, title).press('Tab');
}

test.describe('SurveyJS', () => {
    test('Clear removes the answers and shows the initial data', async ({ page }) => {
        await open(page, [ask('First', { data: { q: 'initial' } })]);
        await expect(form(page, 'First')).toHaveValue('initial', { timeout: 15000 });
        await answer(page, 'First', 'Ada');
        await press(page, 'OK');
        await expect(output(page)).toContainText(ADA);
        await page.locator('.survey-container + button + button').click();
        await expect(output(page)).not.toContainText('__output__');
        await expect(form(page, 'First')).toHaveValue('initial');
    });

    test('the second model can be answered first, and answers are in the link', async ({ page }) => {
        await open(page, [ask('First'), ask('Second')]);
        await answer(page, 'Second', 'Ada');
        await press(page, 'OK', 1);
        await expect(output(page)).toContainText(ADA);
        await page.waitForTimeout(500);    // the link is updated
        await page.reload();
        await expect(form(page, 'Second')).toHaveValue('Ada', { timeout: 15000 });
        await expect(form(page, 'First')).toHaveValue('');
        await expect(output(page)).toContainText(ADA);
    });

    test('answers are not given to another survey', async ({ page }) => {
        const options = { data: [[{ q: 'Ada' }]] };
        await open(page, [ask('Old recipe')], options, '@preview/SurveyJS');    // its name before, and no fingerprint
        await expect(form(page, 'Old recipe')).toHaveValue('Ada', { timeout: 15000 });
        await press(page, 'OK');
        await expect(output(page)).toContainText(ADA);
        const input = page.getByTestId('InputPanel-textarea').getByRole('textbox');
        await input.fill(ask('Another'));
        await expect(form(page, 'Another')).toHaveValue('', { timeout: 15000 });
        await expect(output(page)).not.toContainText('__output__');
        await input.fill(ask('Old recipe'));
        await expect(form(page, 'Old recipe')).toHaveValue('Ada', { timeout: 15000 });
        await expect(output(page)).toContainText(ADA);
    });

    test('the button of the survey is as OK', async ({ page }) => {
        await open(page, [ask('First', { showCompleteButton: true })]);
        await answer(page, 'First', 'Ada');
        await page.locator('.survey-container').getByRole('button', { name: 'Complete' }).click();
        await expect(output(page)).toContainText(ADA);
    });
});
