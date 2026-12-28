import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Templates of dumbo-asp", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("Search Models expands them, without a server", async () => {
        await recipe.input('link(1,2). link(2,3).');
        await recipe.search_models('__apply_template__("@dumbo/transitive closure", (relation, link), (closure, reach)).\n#show reach/2.');
        await recipe.output('reach(1,2). reach(2,3). reach(1,3).');
    });

    test("also those of the program", async () => {
        await recipe.input('num(1). num(4).');
        await recipe.search_models('__template__("twice"). double(2*X) :- value(X). __end__.\n__apply_template__("twice", (value, num), (double, even)).\n#show even/1.');
        await recipe.output('even(2). even(8).');
    });
});
