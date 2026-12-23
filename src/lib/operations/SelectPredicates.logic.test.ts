import {describe, expect, it} from 'vitest';
import {apply} from './SelectPredicates.logic';
import {models, strings, test_context} from '$lib/core/testing';

describe('Select Predicates', () => {
    it('keeps only the selected predicates', async () => {
        const input = models(['a', 'b(1)', 'c'], ['b(2)']);
        const options = {predicates: ['b', 'c'], other_predicates: []};
        expect(strings(await apply(input, options, test_context()))).toEqual([['b(1)', 'c'], ['b(2)']]);
    });

    it('selects terms that are not atoms with CONSTANTS', async () => {
        const input = models(['a', '1', '"x"']);
        expect(strings(await apply(input, {predicates: ['CONSTANTS']}, test_context()))).toEqual([['1', '"x"']]);
    });

    it('shows the input to the UI, which lists its predicates', async () => {
        const input = models(['a']);
        const context = test_context();
        await apply(input, {predicates: []}, context);
        expect(context.shown).toEqual([input]);
    });
});
