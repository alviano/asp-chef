import { describe, expect, it } from 'vitest';
import { link_in_new_version } from '$lib/core/new_version';
import { compress, uncompress } from '$lib/core/recipe_format';

const recipe_of = (link: string) => uncompress(new URL(link).hash.slice(1).replace('%21', ''));

describe('link_in_new_version', () => {
    it('keeps the recipe, saved with version 2', () => {
        const json = {version: 1, input: ['a. § b.'], recipe: [{id: '1', operation: 'Nop', options: {apply: true}}]};
        const link = link_in_new_version('https://example.org/v2/', `${compress(json)}!`);
        expect(link.startsWith('https://example.org/v2/#')).toBe(true);
        expect(recipe_of(link)).toEqual({...json, version: 2});
    });

    it('opens an empty recipe if there is none', () => {
        expect(recipe_of(link_in_new_version('https://example.org/v2/', ''))).toEqual({recipe: [], version: 2});
    });
});
