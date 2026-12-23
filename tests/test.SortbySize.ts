import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Sort by Increasing and Decreasing Size", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("increasing size, ties in input order", async () => {
        await recipe.input(`a. b. c. § d. § e. f. § g.`);
        await recipe.sort_by_increasing_size();
        await recipe.output(`
d.
§
g.
§
e.
f.
§
a.
b.
c.
        `);
    });

    test("decreasing size, ties in input order", async () => {
        await recipe.input(`d. § a. b. c. § g. § e. f.`);
        await recipe.sort_by_decreasing_size();
        await recipe.output(`
a.
b.
c.
§
e.
f.
§
d.
§
g.
        `);
    });
});
