import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Intersection", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("atoms true in every answer set of each model and the rules", async () => {
        await recipe.input(`p(1). p(2).`);
        await recipe.intersection(`{q(X) : p(X)} = 1. r :- q(_).`);
        await recipe.output(`
p(1).
p(2).
r.
        `);
    });
});
