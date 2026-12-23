import {describe, expect, it} from 'vitest';
import {apply} from './Markdown.logic';
import {models, strings, test_context} from '$lib/core/testing';

describe('Markdown', () => {
    const input = models(['__md__("IyBUaXRsZQ==")', 'a']);

    it('removes the content from the output', async () => {
        const options = {predicate: '__md__', echo: false};
        expect(strings(await apply(input, options, test_context()))).toEqual([['a']]);
    });

    it('keeps the content with echo', async () => {
        const options = {predicate: '__md__', echo: true};
        expect(await apply(input, options, test_context())).toBe(input);
    });

    it('shows the input to the UI, which renders the content', async () => {
        const context = test_context();
        await apply(input, {predicate: '__md__', echo: false}, context);
        expect(context.shown).toEqual([input]);
    });
});
