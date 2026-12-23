import {describe, expect, it} from 'vitest';
import {apply} from './Table.logic';
import {models, test_context} from '$lib/core/testing';

// searching and sorting are done by the table in the UI (tests/test.Table.ts): the logic forwards and shows the input
describe('Table', () => {
    const input = models(['a', 'b(1)'], ['c']);

    it('forwards the input', async () => {
        expect(await apply(input, {}, test_context())).toBe(input);
    });

    it('shows the input to the table', async () => {
        const context = test_context();
        await apply(input, {}, context);
        expect(context.shown).toEqual([input]);
    });
});
