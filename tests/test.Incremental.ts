import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

test.describe("Programs in steps", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("have the models of the first step that has some", async () => {
        await recipe.input('goal(2).');
        await recipe.search_models('#program base. at(0,0).\n#program step(t). {at(X+1,t)} :- at(X,t-1).\n#program check(t). :- query(t), goal(G), not at(G,t).\n#show at/2.');
        await recipe.output('at(0,0). at(1,1). at(2,2).');
    });

    test("can be those of a template", async () => {
        await recipe.input('action(a). action(b). precondition(b,p). adds(a,p). adds(b,q). goal(q).');
        await recipe.search_models('__apply_template__("@dumbo/incremental STRIPS planning").\n#show occurs/2.');
        await recipe.output('occurs(a,1). occurs(b,2).');
    });
});
