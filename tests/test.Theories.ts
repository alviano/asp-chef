import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

const RULES = '&diff{ 0 - start(T) } <= 0 :- task(T,_).\n&diff{ start(T) - start(S) } <= -D :- before(T,S), task(T,D).\n#show.';

test.describe("Constraints of a theory", () => {
    let recipe;
    let engines: string[];

    test.beforeEach(async ({ page }) => {
        engines = [];
        page.on('request', (request) => {
            if (/\burl\b/.test(new URL(request.url()).search)) return;     // of the development server: the address of the file
            const name = /(clingo-dl|clingcon|clingo-lpx)(64)?\.(js|wasm)/.exec(request.url().replace(/-[\w-]{8}(?=\.(js|wasm))/, ''))?.[0];
            if (name) engines.push(name);
        });
        recipe = await TestRecipe.create(page);
    });

    test("are not known by other programs, that do not download their solver", async () => {
        await recipe.input('task(a,3). task(b,1). before(a,b).');
        await recipe.search_models('#show before/2.');
        await recipe.output('before(a,b).');
        expect(engines).toEqual([]);
    });

    test("give the values of the variables, also decimals", async () => {
        await recipe.input('task(a,1.5). task(b,1). before(a,b).');
        await recipe.search_models(RULES);
        await recipe.output('__value__(start(a),0.0). __value__(start(b),1.5).');
        expect(new Set(engines)).toEqual(new Set(['clingo-dl.js', 'clingo-dl.wasm']));
    });

    test("templates of dumbo-asp can use them", async () => {
        await recipe.input('job(a). len(a,3).');
        await recipe.search_models('__apply_template__("@dumbo/dl task times", (task, job), (duration, len), (start, begins), (end, ends)).\n#show.');
        await recipe.output('__value__(begins(a),0). __value__(ends(a),3).');
    });

    test("sums of integer variables have another solver, also for the best model with many values", async () => {
        await recipe.input('limit(70).');
        await recipe.optimize('&dom{ 0..800000 } = x. &sum{ 2*x } <= L :- limit(L). &maximize{ x }.');
        await recipe.output('limit(70). __value__(x,35). __costs__((-35,)).');
        expect(new Set(engines)).toEqual(new Set(['clingcon.js', 'clingcon.wasm']));
    });

    test("Optimize finds the shortest total time, with decimals, and all the best orders", async () => {
        await recipe.input('task(a,1.5). task(b,1).');
        await recipe.optimize('1 { before(a,b); before(b,a) } 1. &diff{ start(T) - end } <= -D :- task(T,D). &minimize{ end }. &show{ end }. #show before/2.\n' + RULES.replace('#show.', ''), { number: 0, click_raise_error: true });
        await recipe.output('before(b,a). __value__(end,2.5). __costs__((2.5,)). \u00a7 before(a,b). __value__(end,2.5). __costs__((2.5,)).');
        expect(new Set(engines)).toEqual(new Set(['clingo-dl.js', 'clingo-dl.wasm']));
    });

    test("a decimal in a sum is an error", async ({ page }) => {
        await recipe.search_models('&sum{ 1.5*x } <= 3.');
        await expect(page.getByTestId("OutputPanel-textarea")).toContainText('only integers are supported, but 1.5 is not', { timeout: 15000 });
    });

    test("templates of dumbo-asp can use sums", async () => {
        await recipe.input('range(x,4,9). coef(c,x,2). cap(c,9).');
        await recipe.search_models('__apply_template__("@dumbo/csp variable domain", (domain, range)). __apply_template__("@dumbo/csp linear inequalities", (coefficient, coef), (bound, cap)). #show.');
        await recipe.output('__value__(x,4).');
    });

    test("rational numbers have a third solver, with exact values and numbers", async () => {
        await recipe.input('food(oats,0.12). food(soy,0.36).');
        await recipe.optimize('__theory__(lpx). &sum{ kilos(F) } >= 0 :- food(F,_). &sum{ kilos(F) : food(F,_) } = 1. &sum{ P*kilos(F) : food(F,P) } >= 0.2. &minimize{ 2*kilos(soy) }. #show.');
        await recipe.output('__value__(kilos(oats),"2/3",0.6666666667). __value__(kilos(soy),"1/3",0.3333333333). __costs__((0.6666666667,)).');
        expect(new Set(engines)).toEqual(new Set(['clingo-lpx.js', 'clingo-lpx.wasm']));
    });

    test("templates of dumbo-asp can use rational numbers", async () => {
        await recipe.input('coef(c,x,3). cap(c,1).');
        await recipe.search_models('__apply_template__("@dumbo/lpx linear inequalities", (coefficient, coef), (bound, cap)). &maximize{ x }. #show.');
        await recipe.output('__value__(x,"1/3",0.3333333333).');
    });

    test("a slow download is not a program that takes too long, also after another program was stopped", async ({ page }) => {
        await recipe.search_models('{x(1..60)}. :- #sum{X,X : x(X)} != 911. :- #count{X : x(X)} != 31. p(X,Y,Z,W) :- X=1..300, Y=1..300, Z=1..300, W=1..300.');
        await page.waitForTimeout(1500);    // it is running, and its timeout is in 3.5 seconds or less
        await page.context().route(/clingo-dl[^/]*\.wasm(?!.*\burl\b)/, async route => {
            await new Promise(resolve => setTimeout(resolve, 6500));    // the timeout is 5 seconds
            await route.continue();
        });
        await page.getByTestId('SearchModels-rules').getByRole('textbox').fill('&diff{ 0 - x } <= -3.');
        await expect(page.getByTestId("OutputPanel-textarea")).toContainText('__value__(x,3)', { timeout: 25000 });
    });

    test("a failed download is reported, and tried again by the next run", async ({ page }) => {
        const engine = /clingo-dl[^/]*\.(js|wasm)(?!.*\burl\b)/;
        await page.context().route(engine, route => route.abort());
        await recipe.search_models('&diff{ 0 - x } <= -3.');
        await expect(page.getByTestId("OutputPanel-textarea")).toContainText('Cannot load clingo-dl', { timeout: 15000 });
        await page.context().unroute(engine);
        await page.getByTestId('SearchModels-rules').getByRole('textbox').fill('&diff{ 0 - x } <= -4.');
        await expect(page.getByTestId("OutputPanel-textarea")).toContainText('__value__(x,4)', { timeout: 15000 });
    });
});
