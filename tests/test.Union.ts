import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Union", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("atoms true in some answer set of each model and the rules", async () => {
        await recipe.input(`p(1). p(2).`);
        await recipe.union(`{q(X) : p(X)} = 1.`);
        await recipe.output(`
p(1).
p(2).
q(1).
q(2).
        `);
    });

    test("each model is processed on its own", async () => {
        await recipe.input(`a. § b.`);
        await recipe.union(`c :- a.`);
        await recipe.output(`
a.
c.
§
b.
        `);
    });
});
