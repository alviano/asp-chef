import {expect, test} from "vitest";
import {restore_problem, restores_of, store_above, store_name} from "$lib/stored";

const ingredient = (id: string, operation: string, options = {}) => ({id, operation, options: {apply: true, ...options}}) as any;
const recipe = [
    ingredient('s1', 'Store'), ingredient('s2', 'Store', {apply: false}), ingredient('r', 'Restore', {store: 's1'}),
    ingredient('s3', 'Store'), ingredient('n', 'Recipe'),
];

test("the last Store that runs above a place", () => {
    expect([0, 1, 2, 3, 4].map(index => store_above(recipe, index))).toEqual([-1, 0, 0, 0, 3]);
    expect(restores_of(recipe, 's1')).toEqual([2]);
    expect(restores_of(recipe, 's3')).toEqual([]);
});

test("a Store can have a name", () => {
    const named = [ingredient('s', 'Store', {name: ' initial facts '}), ...recipe];
    expect([0, 1, 5].map(position => store_name(named, position))).toEqual(['#1. initial facts', '#2. Store', '#6. Recipe']);
    expect(restore_problem([...recipe, ...named], 0, 's')).toBe('#6. initial facts must be above this ingredient.');
});

test("what cannot be restored, and why", () => {
    expect(restore_problem(recipe, 2, 's1')).toBeUndefined();
    expect(restore_problem(recipe, 2, 's2')).toMatch(/^#2\. Store is skipped/);
    expect(restore_problem(recipe, 2, 's3')).toMatch(/^#4\. Store must be above/);
    expect(restore_problem(recipe, 2, 'removed')).toMatch(/not in the recipe/);
    expect(restore_problem(recipe, 2, '')).toMatch(/^Choose/);
    expect(restore_problem(recipe, 0, '')).toMatch(/^Add a Store/);
});

test("a Store inside an ingredient Recipe", () => {
    expect(restore_problem(recipe, 4, 'inside', 'n')).toBeUndefined();      // both are in the same ingredient
    expect(restore_problem(recipe, 2, 'inside', 'n')).toMatch(/^#5\. Recipe must be above/);
});
