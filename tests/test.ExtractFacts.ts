import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

async function check(recipe, input, expected_output) {
    await recipe.input(input, false, true);
    await recipe.extract_facts({
        echo: false,
    });
    await recipe.output(expected_output);
}

test.describe("Extract Facts", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("only facts", async () => {
        await check(recipe, `
a(1).
b(2,c,"ddd").        
        `, `
a(1).
b(2,c,"ddd").
        `);
    });

    test("facts mixed to text", async () => {
        await check(recipe, `
somethign here
a(1).
and there b(2,c,"ddd").        
        `, `
a(1).
b(2,c,"ddd").
        `);
    });


    // f(a b) looks like an atom, but it can't be parsed
    const WITH_ERROR = `See f(a b) and g(1).`;
    const PARSE_ERROR = 'Error: This is not an atom: f(a b) (Expected "(", ")", ",", or [ \\t\\n] but "b" found.)';

    test("errors are skipped by default", async () => {
        await recipe.input(``);
        await recipe.encode(WITH_ERROR);
        await recipe.extract_facts();
        await recipe.output(`g(1).`);
    });

    test("errors can be reported", async () => {
        await recipe.input(``);
        await recipe.encode(WITH_ERROR);
        await recipe.extract_facts({ raise_error: true });
        await recipe.output(`
Stopped at #2. Extract Facts.
${PARSE_ERROR}.
        `);
    });

    test("errors can drop the model", async () => {
        await recipe.input(``);
        await recipe.encode(WITH_ERROR);
        await recipe.extract_facts({ block_process: true });
        await recipe.output(``);
    });

    test("errors can drop the model, and be reported", async () => {
        await recipe.input(``);
        await recipe.encode(WITH_ERROR);
        await recipe.extract_facts({ block_process: true, raise_error: true });
        await recipe.output(`Stopped at #2. Extract Facts. ${PARSE_ERROR}.`);
    });
});