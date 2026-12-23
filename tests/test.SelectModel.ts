import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Select Model", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("the model at the given index (from 1)", async () => {
        await recipe.input(`a. § b. § c.`);
        await recipe.select_model(2);
        await recipe.output(`b.`);
    });

    test("the first model by default", async () => {
        await recipe.input(`a. § b.`);
        await recipe.ingredient('Select Model');
        await recipe.output(`a.`);
    });
});
