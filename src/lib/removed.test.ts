import { beforeEach, describe, expect, it } from 'vitest';
import type { Ingredient } from '$lib/core/recipe_format';
import { forget_removed, remember_removed, take_removed } from './removed.svelte';

const recipe = (ids: string) => [...ids].map(id => ({ id, operation: 'Nop', options: {} }) as Ingredient);

describe('the place of an ingredient that is put back', () => {
    beforeEach(forget_removed);

    it.each([
        ['abc', 1, 'ac', 1], ['abc', 0, 'bc', 0], ['abc', 2, 'ab', 2], ['a', 0, '', 0],    // same recipe
        ['abc', 1, 'xac', 2], ['abc', 1, 'ca', 0], ['abc', 2, 'axb', 3], ['abc', 1, 'xa', 2],    // it changed
        ['abc', 2, 'x', 1], ['abc', 1, 'xyz', 1],     // nothing of what was around it
    ])('%s without the one at %i, now %s: at %i', (before, index, now, expected) => {
        remember_removed(recipe(before), index);
        expect(take_removed(recipe(now))).toEqual({ index: expected, ingredient: recipe(before)[index] });
        expect(take_removed(recipe(now))).toBeUndefined();
    });
});
