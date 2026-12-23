import { describe, expect, it } from 'vitest';
import { Recipe } from '$lib/recipe';
import { recipe } from '$lib/stores';

// for LLMs (AI assistants) and people: strings that YAML would read as something else must be quoted
describe('ingredients as YAML', () => {
    it('have their options, without the common ones', async () => {
        recipe.set([{
            id: '1', operation: '@LLMs/Config', options: {
                stop: false, apply: true, show: true, readonly: false, hide_header: false,
                rules: 'a :- b.\n{c}.', at: '@x', number: 1, text: '1', yes: 'yes', bool: true, empty: '', none: null, colon: 'a: b', quote: 'say "hi"', list: ['x', { y: 1 }],
                long: 'word '.repeat(40).trim(),
            },
        }]);
        const yaml = await Recipe.ingredients_to_yaml(0);
        expect(yaml).toMatchSnapshot();
        const { load } = await import('js-yaml');
        const { stop: _a, apply: _b, show: _c, readonly: _d, hide_header: _e, ...options } = structuredClone(await new Promise<any>(resolve => { recipe.subscribe(resolve)(); }))[0].options;
        expect(load(yaml)).toEqual([{ operation: '@LLMs/Config', options }]);
        recipe.set([]);
    });
});
