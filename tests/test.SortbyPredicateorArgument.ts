import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Sort by Predicate or Argument", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("by predicate", async () => {
        await recipe.input(`c. b(2). a(1).`);
        await recipe.sort_by_predicate_or_argument(0);
        await recipe.output(`
a(1).
b(2).
c.
        `);
    });

    test("by argument, numbers", async () => {
        await recipe.input(`p(10,a). p(2,b). p(3,c).`);
        await recipe.sort_by_predicate_or_argument(1);
        await recipe.output(`
p(2,b).
p(3,c).
p(10,a).
        `);
    });

    test("by argument, descending", async () => {
        await recipe.input(`p(10,a). p(2,b). p(3,c).`);
        await recipe.sort_by_predicate_or_argument(1, true);
        await recipe.output(`
p(10,a).
p(3,c).
p(2,b).
        `);
    });

    test("each model is sorted", async () => {
        await recipe.input(`p(2). p(1). § q(b). q(a).`);
        await recipe.sort_by_predicate_or_argument(1);
        await recipe.output(`
p(1).
p(2).
§
q(a).
q(b).
        `);
    });

    test("sorts are stable: the last one is the main criterion, also when descending", async () => {
        await recipe.input(`p(1,b). p(2,a). p(1,a). p(2,b).`);
        await recipe.sort_by_predicate_or_argument(2);
        await recipe.sort_by_predicate_or_argument(1, true);
        await recipe.output(`
p(2,a).
p(2,b).
p(1,a).
p(1,b).
        `);
    });
});
