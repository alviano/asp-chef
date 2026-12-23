import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

// the models of a reified program under the semantics of a meta encoding (computed by Search Models)
async function check(recipe, semantics, program, expected_output) {
    await recipe.input(``);
    await recipe.reify_program(program);
    await recipe.meta_models(semantics);
    await recipe.search_models(``, { number: 0, click_raise_error: true });   // all models: no error
    await recipe.sort_canonical();
    await recipe.sort_models_canonically();
    await recipe.output(expected_output);
}

test.describe("Meta Models", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    // b and c support each other: {b, c} is a supported model, not a stable model
    const LOOP = `{a}. b :- c. c :- b. b :- a.`;

    test("stable models", async () => {
        await check(recipe, 'Stable', LOOP, `
EMPTY MODEL
§
a.
b.
c.
        `);
    });

    test("supported models", async () => {
        await check(recipe, 'Supported', LOOP, `
EMPTY MODEL
§
a.
b.
c.
§
b.
c.
        `);
    });

    test("classical models", async () => {
        await check(recipe, 'Classical', `a :- not b. b :- not a.`, `
a.
§
a.
b.
§
b.
        `);
    });

    // pairs (Atom,h) and (Atom,t): the atoms true here and there; (∅, {b, c}) is the model that is not total
    test("here-and-there models", async () => {
        await check(recipe, 'Here and There', LOOP, `
EMPTY MODEL
§
(a,h).
(a,t).
(b,h).
(b,t).
(c,h).
(c,t).
§
(b,h).
(b,t).
(c,h).
(c,t).
§
(b,t).
(c,t).
        `);
    });
});
