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
        } else if (entry.name.endsWith('.svelte') && !entry.name.startsWith('+')) {
            const match = readFileSync(join(dir, entry.name), 'utf8').match(/const operation = (["'])(.+?)\1;/);
            if (match) {
                res.push(match[2]);
            }
        }
    }
    return res.sort();
}

// errors not related to operations (e.g., service worker is not available in the dev server)
const IGNORED_PAGE_ERRORS = [/ServiceWorker/];

// Svelte warnings (in the console, only in development) that point to a bug in an operation
const FAILING_WARNINGS = [/binding_property_non_reactive/, /ownership_invalid_mutation/, /state_proxy_equality_mismatch/];

test.describe("Smoke", () => {
    const operations = operation_names();

    test("operations are found", () => {
        expect(operations.length).toBeGreaterThan(100);
    });

    for (const operation of operations) {
        test(operation, async ({ page }) => {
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

            const recipe = await TestRecipe.create(page);
            await recipe.input('a. b(1,"x"). c(a,b).');
            await recipe.ingredient(operation);
            await page.waitForTimeout(1000);

            expect(errors).toEqual([]);
        });
    }
});
