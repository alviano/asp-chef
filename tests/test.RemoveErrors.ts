import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Remove Errors", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("removes the models reporting errors", async () => {
        await recipe.input(`a. § b.`);
        await recipe.search_models(`:- a.`);
        await recipe.remove_errors();
        await recipe.output(`b.`);
    });

    test("the recipe stops at the other errors, and the pattern is case-insensitive", async () => {
        await recipe.input(`a. § b.`);
        await recipe.search_models(`:- a.`);
        await recipe.remove_errors('NO SUCH ERROR');
        await recipe.output(`
Stopped at #1. Search Models.
Error: Expecting 1 models, found 0.
        `);
    });

    test("the pattern matches", async () => {
        await recipe.input(`a. § b.`);
        await recipe.search_models(`:- a.`);
        await recipe.remove_errors('EXPECTING 1');
        await recipe.output(`b.`);
    });
});
