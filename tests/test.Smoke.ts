import {expect, test} from '@playwright/test';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {TestRecipe} from "./utils.js";

/*
 * Smoke test for every operation: add it as the only ingredient of a recipe and check that the page does not crash.
 * It does not check the output of operations (see the dedicated test files for that), but it is a safety net for
 * refactoring operations that are not covered by other tests (e.g., visualizations).
 */

const OPERATIONS_DIR = join(process.cwd(), 'src/lib/operations');

// operations that cannot be added from the operations panel
const EXCLUDED_DIRS = ['@deprecated'];

function operation_names(dir = OPERATIONS_DIR): string[] {
    const res = [];
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
        if (entry.isDirectory()) {
            if (!EXCLUDED_DIRS.includes(entry.name)) {
                res.push(...operation_names(join(dir, entry.name)));
            }
        } else if ((entry.name.endsWith('.svelte') || entry.name.endsWith('.logic.ts')) && !entry.name.startsWith('+')) {
            // the name is in Name.logic.ts for operations whose logic is separated from the UI, in Name.svelte otherwise
            const match = readFileSync(join(dir, entry.name), 'utf8').match(/const operation = (["'])(.+?)\1;/);
            if (match) {
                res.push(match[2]);
            }
        }
    }
    return [...new Set(res)].sort();
}

// errors not related to operations (e.g., service worker is not available in the dev server)
const IGNORED_PAGE_ERRORS = [/ServiceWorker/];

// Svelte warnings (in the console, only in development) that point to a bug in an operation
const FAILING_WARNINGS = [/binding_property_non_reactive/, /ownership_invalid_mutation/, /state_proxy_equality_mismatch/];

// their libraries include core-js, that tests `[, 1].includes(undefined, 1)` when loaded: Svelte ignores the second
// argument, and gives this warning by mistake
const CORE_JS_OPERATIONS = ['Billboard.js', '@vis.js/Graph2d', '@vis.js/Network', '@vis.js/Timeline'];
const CORE_JS_WARNING = /state_proxy_equality_mismatch/;

// page errors and failing warnings of the page, collected while the test runs
function collect_errors(page): string[] {
    const errors: string[] = [];
    page.on('pageerror', error => {
        if (!IGNORED_PAGE_ERRORS.some(pattern => pattern.test(error.message))) {
            errors.push(error.message);
        }
    });
    page.on('console', message => {
        if (FAILING_WARNINGS.some(pattern => pattern.test(message.text()))) {
            errors.push(message.text());
        }
    });
    return errors;
}

test.describe("Smoke", () => {
    // the tests are independent (each one has its own page): they run in parallel, on all workers
    test.describe.configure({ mode: 'parallel' });

    const operations = operation_names();

    test("operations are found", () => {
        expect(operations.length).toBeGreaterThan(100);
    });

    for (const operation of operations) {
        test(operation, async ({ page }) => {
            const errors = collect_errors(page);

            const recipe = await TestRecipe.create(page);
            await recipe.input('a. b(1,"x"). c(a,b).');
            await recipe.ingredient(operation);
            await page.waitForTimeout(1000);

            expect(errors.filter(error => !(CORE_JS_OPERATIONS.includes(operation) && CORE_JS_WARNING.test(error)))).toEqual([]);
        });
    }
});

/*
 * Operations edit their own options (a binding, or `options.x = ...` followed by `edit()`): in development, Svelte
 * warns if the recipe panel does not pass options with `bind:options` (or the operation does not declare them with
 * `$bindable()`). Adding an operation, as in the smoke test above, does not edit its options.
 */
test.describe("Editing options", () => {
    test("toggle and input of an operation", async ({ page }) => {
        const errors = collect_errors(page);

        const recipe = await TestRecipe.create(page);
        await recipe.input('a. b(1,"x").');
        await recipe.markdown(async () => { /* nothing to check */ }, { predicate: '__md__', echo: true });
        await recipe.select_predicates('a');
        await page.waitForTimeout(1000);

        expect(errors).toEqual([]);
    });
});
