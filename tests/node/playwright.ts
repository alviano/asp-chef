// Stands in for '@playwright/test' when the browser tests run in Node (vitest.recipes.config.ts): the tests get no
// page (TestRecipe in ./utils.ts runs the recipe in Node), and `expect` is vitest's.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Fixtures = { page: null };
type Body = (fixtures: Fixtures) => unknown;

const fixtures: Fixtures = { page: null };
const TIMEOUT = 60000;

function test(name: string, body: Body) {
    it(name, () => body(fixtures), TIMEOUT);
}
test.describe = (name: string, body: () => void) => describe(name, body);
test.beforeEach = (body: Body) => beforeEach(() => body(fixtures), TIMEOUT);
test.afterEach = (body: Body) => afterEach(() => body(fixtures), TIMEOUT);
test.skip = (name: string, body: Body) => it.skip(name, () => body(fixtures));
test.only = (name: string, body: Body) => it.only(name, () => body(fixtures), TIMEOUT);

export { test, expect };
