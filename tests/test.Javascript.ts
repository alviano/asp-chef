import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };

// /headless with input a. and one Javascript ingredient for each code
async function run(page, ...codes: string[]) {
    const recipe = codes.map((code, index) => ({
        id: `js-${index}`, operation: 'Javascript', options: { ...COMMON_OPTIONS, height: 500, code, options: { X: 'b' } },
    }));
    await page.goto(`/headless#${compress({ version: 1, input: ['a.'], recipe })}%21`);
    return page.getByTestId('Headless-output');
}

test.describe("Javascript", () => {
    test("the code transforms the models, with its options", async ({ page }) => {
        const output = await run(page,
            'return input.map(part => [...part, { str: options.X }]);',
            'await new Promise(resolve => setTimeout(resolve, 50)); return [...input, [{ str: "c(1)" }]];');
        await expect(output).toHaveText('a. b. § c(1).', { timeout: 15000 });
    });

    test("an error is reported", async ({ page }) => {
        const output = await run(page, 'throw new Error("my error");');
        await expect(output).toContainText('my error', { timeout: 15000 });
    });

    test("code without a return statement is reported", async ({ page }) => {
        const output = await run(page, 'input.length;');
        await expect(output).toContainText('The code returned nothing', { timeout: 15000 });
    });

    test("a result that cannot be sent by the web worker is reported", async ({ page }) => {
        const output = await run(page, 'return [[() => 1]];');
        await expect(output).toContainText('could not be cloned', { timeout: 15000 });
    });
});
