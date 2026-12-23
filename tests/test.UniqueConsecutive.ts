import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Unique Consecutive", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("only consecutive duplicates are removed (unlike Unique)", async () => {
        await recipe.input(`a. § a. § b. § a.`);
        await recipe.unique_consecutive();
        await recipe.output(`
a.
§
b.
§
a.
        `);
    });
});
