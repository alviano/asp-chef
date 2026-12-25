import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

async function check(recipe, input, rules, predicates, expected_output) {
    await recipe.input(input);
    await recipe.optimize(rules);
    await recipe.select_predicates(...predicates);
    await recipe.output(expected_output);
}

test.describe("Optimize operation", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("minimum sum above a threshold", async () => {
        await check(recipe, `
a(5).
a(10).
a(12).
a(18).
        `, `
{b(X)} :- a(X).
:- #sum{X : b(X)} < 13.
:~ b(X). [X@1, X]
        `, ['b'], `
b(5).
b(10).
        `)
    });

    // b(1) and b(2) are optimal (cost 0), b(3) is not
    const TWO_OPTIMA = `{b(X) : a(X)} = 1. :~ b(3). [1@1]`;

    test("several optimal models, with their costs", async () => {
        await recipe.input(`a(1). a(2). a(3).`);
        await recipe.optimize(TWO_OPTIMA, { number: 2 });
        await recipe.select_predicates('b', '__costs__');
        await recipe.output(`
b(1).
__costs__((0,)).
§
b(2).
__costs__((0,)).
        `);
    });

    test("an error if the optimal models are not as many as expected", async () => {
        await recipe.input(`a(1). a(2). a(3).`);
        await recipe.optimize(TWO_OPTIMA, { number: 3 });
        await recipe.output(`Stopped at #1. Optimize. Error: Expecting 3 optimal models, found 2.`);
    });

    test("no models: an error, or no output if errors are not raised", async () => {
        await recipe.input(`a.`);
        await recipe.optimize(`:- a. :~ a. [1@1]`);
        await recipe.output(`Stopped at #1. Optimize. Error: Expecting 1 optimal models, found 0.`);
    });

    test("no models and no error", async () => {
        await recipe.input(`a.`);
        await recipe.optimize(`:- a. :~ a. [1@1]`, { click_raise_error: true });
        await recipe.output(``);
    });

    test("input atoms as constraints: they must be derived", async () => {
        await recipe.input(`b(2).`);
        await recipe.optimize(`{b(X) : X = 1..3} = 1. :~ b(X). [X@1]`, { click_use_constraints: true });
        await recipe.select_predicates('b');
        await recipe.output(`b(2).`);
    });

    test("input atoms as facts", async () => {
        await recipe.input(`c.`);
        await recipe.optimize(`{b(X) : X = 1..3} = 1. :~ b(X). [X@1]`);
        await recipe.select_predicates('b', 'c');
        await recipe.output(`
c.
b(1).
        `);
    });
});