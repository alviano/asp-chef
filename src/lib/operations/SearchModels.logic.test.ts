import {describe, expect, it} from 'vitest';
import {apply, default_extra_options} from './SearchModels.logic';
import {get_defaults} from '$lib/core/operation';
import {models, strings, test_context} from '$lib/core/testing';

const defaults = get_defaults(default_extra_options);

function clingo(answer: (program: string) => string[][]) {
    const programs: string[] = [];
    return {
        programs,
        search_model: async () => { throw new Error('unexpected'); },
        search_models: async (program: string) => {
            programs.push(program);
            return answer(program);
        },
    };
}

describe('Search Models', () => {
    it('sends input atoms and rules to clingo, and parses the models found', async () => {
        const the_clingo = clingo(() => [['a', 'b(1)'], ['a', 'c']]);
        const output = await apply(models(['a']), {...defaults, rules: 'b(1) | c.', number: 2},
            test_context({clingo: the_clingo}));
        expect(the_clingo.programs).toEqual(['a.\nb(1) | c.']);
        expect(strings(output)).toEqual([['a', 'b(1)'], ['a', 'c']]);
    });

    it('decodes Base64 content and can treat input atoms as constraints', async () => {
        const the_clingo = clingo(() => [[]]);
        const input = models(['__base64__("cC4=")', 'a']);   // "p."
        await apply(input, {...defaults, input_as_constraints: true}, test_context({clingo: the_clingo}));
        expect(the_clingo.programs).toEqual(['p.\n:- not a.\n']);
    });

    it('reports errors and adds them to the output', async () => {
        const the_clingo = clingo(() => { throw new Error('Expecting 1 models, found 0'); });
        const context = test_context({clingo: the_clingo});
        const output = await apply(models(['a']), defaults, context);
        expect(context.errors.map(String)).toEqual(['Error: Expecting 1 models, found 0']);
        expect(strings(output)).toEqual([['Error: Expecting 1 models, found 0']]);
    });
});
