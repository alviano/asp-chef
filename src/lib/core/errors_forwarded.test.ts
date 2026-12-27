import { describe, expect, it } from 'vitest';
import { error_of, parse_atoms, type Model } from './atoms';
import { expand_mustache_queries } from './mustache';
import { models, options_of, strings, test_context } from './testing';
import * as input_union from '$lib/operations/InputUnion.logic';
import * as merge from '$lib/operations/Merge.logic';
import * as remove_errors from '$lib/operations/@deprecated/RemoveErrors.logic';
import * as search_models from '$lib/operations/SearchModels.logic';
import * as show from '$lib/operations/Show.logic';

const ERROR: Model = [{ str: 'TIMEOUT 5 seconds' }];

/** A context whose clingo gives back the facts, and records the programs. */
function context() {
    const programs: string[] = [];
    const facts = (program: string) => {
        programs.push(program);
        return program.match(/^[a-z_]\w*(\(.*\))?(?=\.$)/gm) ?? [];
    };
    return Object.assign(test_context({
        clingo: { search_model: async p => facts(p), search_models: async p => [facts(p)] } as any,
    }), { programs });
}

describe('errors of previous ingredients', () => {
    it('are told from atoms and terms', () => {
        expect(error_of(ERROR)).toEqual(ERROR);
        expect(error_of([...parse_atoms(['a']), ...ERROR])).toEqual(ERROR);
        expect(error_of(parse_atoms(['a', 'b(1)', '-c', '1', '"Error: x"', '(1,2)', '()']))).toBeUndefined();
        expect(error_of([])).toBeUndefined();
    });

    it.each([['Search Models', search_models], ['Show', show]] as const)('%s passes them along, in their position', async (_name, logic) => {
        const ctx = context();
        const input = [...models(['a']), ERROR, ...models(['b'])];
        const output = await logic.apply(input, options_of(logic.default_extra_options as any), ctx);
        expect(strings(output)).toEqual([['a'], ['TIMEOUT 5 seconds'], ['b']]);
        expect(ctx.programs).toHaveLength(2);
        expect(ctx.errors).toEqual([]);     // reported by the ingredient that failed
    });

    it('are the result of operations on all models', async () => {
        const ctx = context();
        expect(await input_union.apply([...models(['a']), ERROR], options_of({}), ctx)).toEqual([ERROR]);
        expect(ctx.programs).toEqual([]);
        const merged = await merge.apply([ERROR], options_of(merge.default_extra_options), ctx);
        expect(error_of(merged[0])).toEqual(ERROR);
    });

    it('are told by Mustache queries, that would hide them with a syntax error', async () => {
        const ctx = context();
        const expand = (part: Model, message: string) => expand_mustache_queries(ctx.clingo, () => {}, part, message, 2, false);
        await expect(expand([{ str: 'No API key found for this server' }], 'Answer: {{= {a} }}'))
            .rejects.toThrow('An ingredient above failed: No API key found for this server');
        expect(ctx.programs).toEqual([]);
        expect(await expand(ERROR, 'no queries')).toBe('no queries');
    });

    it('are removed by Remove Errors, whatever their message', async () => {
        const run = (filter: string) => remove_errors.apply([...models(['a']), ERROR], options_of(remove_errors.default_extra_options, { filter }), context());
        expect(strings(await run(''))).toEqual([['a']]);
        expect(strings(await run('timeout'))).toEqual([['a']]);
        expect(strings(await run('syntax'))).toEqual([['a'], ['TIMEOUT 5 seconds']]);
    });
});
