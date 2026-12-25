import {expect, test} from '@playwright/test';
import {TestRecipe, with_d_test_elements} from "./utils.js";

// MiniZinc is loaded from a CDN when the operation runs
test.describe("MiniZinc", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    // "Ready!" can be shown before MiniZinc is done (it is loaded and runs on its own): wait for the output first
    async function output(expected: string) {
        await with_d_test_elements(recipe.page.getByTestId("OutputPanel-textarea"), async location => {
            await expect(location.locator('.d-test')).toHaveText(expected.trim(), { timeout: 30000 });
        });
        await recipe.output(expected);
    }

    const COLORING = `
int: colors;
int: n;
int: m;
array[1..m] of int: u;
array[1..m] of int: v;
array[1..n] of var 1..colors: node_color;
constraint forall(i in 1..m) (node_color[u[i]] != node_color[v[i]]);
constraint node_color[1] = 1;
constraint forall(i in 2..n) (node_color[i] <= max(node_color[1..i-1]) + 1);
solve satisfy;
`;

    test("values and arrays computed by ASP rules", async () => {
        await recipe.input(`colors(2). edge(1,2). edge(2,3).`);
        await recipe.search_models(`
__input__("colors", value). __input__("colors", C) :- colors(C).
node(X) :- edge(X,_).  node(X) :- edge(_,X).
__input__("n", value). __input__("n", N) :- N = #count{X : node(X)}.
__input__("m", value). __input__("m", M) :- M = #count{U,V : edge(U,V)}.
indexed_edge(I,U,V) :- edge(U,V), I = #count{U1,V1 : edge(U1,V1), (U1,V1) <= (U,V)}.
__input__("u", array). __input__("u", I, U) :- indexed_edge(I,U,_).
__input__("v", array). __input__("v", I, V) :- indexed_edge(I,_,V).
#show __input__/2. #show __input__/3.
        `);
        await recipe.minizinc(COLORING);
        await output(`
__output__("node_color",array).
__output__("node_color",1,1).
__output__("node_color",2,2).
__output__("node_color",3,1).
        `);
    });

    test("names of variables can be constants", async () => {
        await recipe.input(`__input__(n, value). __input__(n, 3).`);
        await recipe.minizinc(`int: n; var 1..n: x; constraint x * 2 > n; solve satisfy;`, {number: 0});
        await output(`
__output__("x",value).
__output__("x",2).
§
__output__("x",value).
__output__("x",3).
        `);
    });

    test("sets with elements and intervals", async () => {
        await recipe.input(`__input__("s", set). __input__("s", 3). __input__("s", 5, 8).`);
        await recipe.minizinc(`set of int: s; var s: x; constraint x > 6; solve satisfy;`, {number: 0});
        await output(`
__output__("x",value).
__output__("x",7).
§
__output__("x",value).
__output__("x",8).
        `);
    });

    test("an input atom of an undeclared variable is reported", async () => {
        await recipe.input(`__input__(n, type, int).`);
        await recipe.minizinc(`int: n; solve satisfy;`);
        await output(`Stopped at #1. MiniZinc. unexpected __input__(n,type,int): the type of variable n is not declared (declare each variable with __input__("name", value), __input__("name", array), __input__("name", array2d) or __input__("name", set), then give its values: __input__("name", 10); __input__("name", index, 10); __input__("name", row, column, 10); __input__("name", element) or __input__("name", from, to)).`);
    });

    test("the solver is stopped after the timeout", async () => {
        await recipe.input(`__input__("n", value). __input__("n", 12).`);
        // 13 pigeons in 12 holes, with no global constraint: the search takes long
        await recipe.minizinc(`int: n; array[1..n+1] of var 1..n: p; constraint forall(i, j in 1..n+1 where i < j)(p[i] != p[j]); solve satisfy;`);
        const message = 'Stopped at #1. MiniZinc. TIMEOUT 5 seconds (it can be increased with a Set Timeout ingredient).';
        // the output is shown after the timeout of 5 seconds (and the time to load MiniZinc)
        await with_d_test_elements(recipe.page.getByTestId("OutputPanel-textarea"), async location => {
            await expect(location.locator('.d-test')).toHaveText(message, { timeout: 30000 });
        });
        await recipe.output(message);
    });
});
