import {describe, expect, it} from 'vitest';
import {apply} from './Unique.logic';
import {models, strings, test_context} from '$lib/core/testing';

describe('Unique', () => {
    it('removes repeated models, keeping the first occurrence', async () => {
        const input = models(['a', 'b'], ['c'], ['a', 'b']);
        expect(strings(await apply(input, {ignored_predicates: []}, test_context()))).toEqual([['a', 'b'], ['c']]);
    });

    it('ignores the given predicates when comparing models', async () => {
        const input = models(['a', 'x(1)'], ['a', 'x(2)']);
        expect(strings(await apply(input, {ignored_predicates: ['x']}, test_context()))).toEqual([['a', 'x(1)']]);
    });

    it('shows the input to the UI', async () => {
        const input = models(['a']);
        const context = test_context();
        await apply(input, {ignored_predicates: []}, context);
        expect(context.shown).toEqual([input]);
    });
});
