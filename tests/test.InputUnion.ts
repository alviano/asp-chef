import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Input Union and Intersection", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("union of the models in input", async () => {
        await recipe.input(`a. b. § b. c.`);
        await recipe.input_union();
        await recipe.output(`
a.
b.
c.
        `);
    });

    test("intersection of the models in input", async () => {
        await recipe.input(`a. b. § b. c. § b. d.`);
        await recipe.input_intersection();
        await recipe.output(`b.`);
    });
});
