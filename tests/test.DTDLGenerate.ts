import {expect, test} from '@playwright/test';
import {Base64} from 'js-base64';
import {TestRecipe, with_d_test_elements} from "./utils.js";

test.describe("@DTDL/Generate", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    async function output_dtdl(page) {
        await recipe.complete_baking();
        let output = '';
        await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async (location) => {
            await expect(location.locator('.d-test')).toHaveText(/^__base64__\("[^"]+"\)\.$/);
            output = await location.locator('.d-test').innerText();
        });
        return JSON.parse(Base64.decode(output.match(/"([^"]+)"/)[1]));
    }

    test("the DTDL generated from a template is sent to the pipeline, and kept in the recipe", async ({ page }) => {
        const ingredient = await recipe.ingredient('@DTDL/Generate');
        await ingredient.getByText('Template', { exact: true }).click();
        await ingredient.getByPlaceholder('e.g., TemperatureSensor').fill('Thermometer');
        await ingredient.getByRole('button', { name: 'Generate from Template' }).click();
        await expect(ingredient.getByText('Quality Score: 100%')).toBeVisible({ timeout: 15000 });
        await ingredient.getByRole('button', { name: 'Send to Pipeline' }).click();

        const dtdl = await output_dtdl(page);
        expect(dtdl['@id']).toBe('dtmi:custom:Thermometer;1');

        await page.waitForTimeout(300);     // the URL is updated after a short delay
        await page.reload();
        expect((await output_dtdl(page))['@id']).toBe('dtmi:custom:Thermometer;1');
        await expect(page.getByTestId('Operation').first().locator('pre.code-preview')).toContainText('dtmi:custom:Thermometer;1');
    });

    test("the generated DTDL survives a new run of the recipe", async ({ page }) => {
        const ingredient = await recipe.ingredient('@DTDL/Generate');
        await ingredient.getByText('Template', { exact: true }).click();
        await ingredient.getByPlaceholder('e.g., TemperatureSensor').fill('Thermometer');
        await ingredient.getByRole('button', { name: 'Generate from Template' }).click();
        await expect(ingredient.getByRole('button', { name: 'Send to Pipeline' })).toBeVisible();

        // a new input reaches the operation: its view must not be recreated (it was, discarding the generated DTDL)
        // (not recipe.output: it leaves the app for /headless)
        await recipe.input('a.');
        await recipe.complete_baking();
        await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async (location) => {
            await expect(location.locator('.d-test')).toHaveText('a.');
        });
        await expect(ingredient.getByRole('button', { name: 'Send to Pipeline' })).toBeVisible();
        await expect(ingredient.getByPlaceholder('e.g., TemperatureSensor')).toHaveValue('Thermometer');
    });
});
