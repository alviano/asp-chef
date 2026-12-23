import {describe, expect, it} from 'vitest';
import {apply, default_extra_options} from './Table.logic';
import {models, test_context, options_of} from '$lib/core/testing';

// searching and sorting are done by the table in the UI (tests/test.Table.ts): the logic forwards and shows the input
describe('Table', () => {
    const input = models(['a', 'b(1)'], ['c']);

    it('forwards the input', async () => {
        expect(await apply(input, options_of(default_extra_options), test_context())).toBe(input);
    });

    it('shows the input to the table', async () => {
        const context = test_context();
        await apply(input, options_of(default_extra_options), context);
        expect(context.shown).toEqual([input]);
    });
});
