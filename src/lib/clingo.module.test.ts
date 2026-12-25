// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from '../../node_modules/clingo-wasm/dist/clingo.js';
import { init, type RunFunction } from '$lib/clingo.module';
import { ClingoCalls } from '$lib/core/clingo';

// what changed between versions of clingo-wasm (0.1.1, clingo 5.6.2 → 0.6.0, clingo 5.8.1): check it when updating
describe('clingo', () => {
    let run: RunFunction;
    let calls: ClingoCalls;

    beforeAll(async () => {
        run = await init(clingo);
        calls = new ClingoCalls(run);
    });

    it('computes models', async () => {
        expect(await calls.search_models('{a}. b.', 0, false)).toEqual([['b'], ['b', 'a']]);
        expect(await calls.search_model('')).toEqual([]);
        await expect(calls.search_model(':- not a.')).rejects.toThrow('NO MODEL');
    });

    it('reifies programs, without the JSON of the output', async () => {
        expect(await calls.reify_program('foo.')).toEqual(
            ['atom_tuple(0)', 'atom_tuple(0,1)', 'literal_tuple(0)', 'rule(disjunction(0),normal(0))', 'output(foo,0)']);
        await expect(calls.reify_program('syntax error')).rejects.toThrow('syntax error');
    });

    it.each(['bb,lin', 'bb,dec', 'usc,oll', 'usc,k,0,5'])('computes optimal models with strategy %s (bounds are not models)', async (strategy) => {
        const optimal = new ClingoCalls((program, number, options) => run(program, number, [...options, `--opt-strategy=${strategy}`]));
        const program = '1 {a(1..4)}. :- a(X), a(Y), X < Y, X+Y < 5. #minimize{1,X : X=1..4, not a(X)}. #show a/1.';
        for (const number of [0, 1]) {
            const models = await optimal.search_optimal_models(program, number, false, 'cost');
            expect(models.map(model => [...model].sort())).toEqual([['a(2)', 'a(3)', 'a(4)', 'cost((1,))']]);
        }
    });

    it.each(['cautious_consequences', 'brave_consequences'] as const)('computes %s', async (method) => {
        const expected = method === 'brave_consequences' ? ['a', 'b', 'c'] : ['c'];
        expect((await calls[method]('1 {a; b} 1. c.')).sort()).toEqual(expected);
    });

    it('reports errors with a readable message, and goes on', async () => {
        for (const [program, options, message] of [
            ['syntax error', [], 'syntax error, unexpected <IDENTIFIER>'],
            ['a.', ['--no-such-option'], 'no-such-option'],
            // the Lua error makes the instance of clingo unusable: a new one is loaded
            ['#script (lua)\nfunction f() error("boom") end\n#end.\na(@f()).', [], 'is there an error in the Lua code?'],
        ] as [string, string[], string][]) {
            const result = await run(program, 1, options) as { Result: string, Error: string };
            expect(result.Result).toBe('ERROR');
            expect(result.Error).toContain(message);
            expect(await calls.search_model('b.')).toEqual(['b']);
        }
    });
});
