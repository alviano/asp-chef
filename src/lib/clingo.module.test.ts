// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from './clingo6/clingo.js';
import clingo64 from './clingo6/clingo64.js';
import { init, type RunFunction } from '$lib/clingo.module';
import { ClingoCalls } from '$lib/core/clingo';

// what changed between versions of clingo (5.6.2 → 5.8.1 → 6): check it when updating
describe.each([['clingo', clingo], ['clingo with 64-bit addresses', clingo64]])('%s', (_name, factory) => {
    let run: RunFunction;
    let calls: ClingoCalls;

    beforeAll(async () => {
        run = await init(factory);
        calls = new ClingoCalls(run);
    });

    it('computes models', async () => {
        expect(await calls.search_models('{a}. b.', 0, false)).toEqual([['b'], ['b', 'a']]);
        expect(await calls.search_model('')).toEqual([]);
        await expect(calls.search_model(':- not a.')).rejects.toThrow('NO MODEL');
    });

    it('simplifies rules with the same head', async () => {
        // it crashed with 64 bits, without clingo6/clasp-64.patch
        expect((await calls.search_models('a :- not b. b :- not a. c :- a. c :- b. d :- a. d :- b. d :- c.', 0, false))
            .map(model => [...model].sort())).toEqual([['b', 'c', 'd'], ['a', 'c', 'd']]);
    });

    it('reifies programs, without the JSON of the output', async () => {
        expect(await calls.reify_program('foo.')).toEqual(
            ['atom_tuple(0)', 'atom_tuple(0,1)', 'literal_tuple(0)', 'rule(disjunction(0),normal(0))', 'output(foo,0)']);
        await expect(calls.reify_program('syntax error')).rejects.toThrow('expected one of');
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

    it('gives the decimals of Lua as decimals, if there are decimals in the arguments', async () => {
        const lua = `#script (lua)
function half(x) return x.number/2 end
function nested(x) return x.arguments[1].number*2 end
function large(x) return x.number*1e19 end
#end.
`;
        const model = async (program: string) => (await calls.search_model(lua + program)).sort();
        expect(await model('a(@half(3.0),@half(4.0)). b(@nested(f(2.0)),@nested((1.5,1))).')).toEqual(['a(1.5,2.0)', 'b(4.0,3.0)']);
        // as in clingo 5, also after a call with decimals
        expect(await model('a(@half(4.0)). b(@half(4)). c(@half(3)). d(@nested(f(2))).')).toEqual(['a(2.0)', 'b(2)', 'c(1.5)', 'd(4)']);
        // it was an error only for some data
        expect(await model('p(1,4.0). p(2,8.0). ok :- #sum{@half(X),I : p(I,X)} = 6.0. #show ok/0.')).toEqual(['ok']);
        await expect(model('a(@large(1.5)).')).rejects.toThrow('too large for a term');
    });

    it.each([
        ['a(2.0**3).', 'integer expected (got 2.0)'],
        ['p(2.5). a(X\\2) :- p(X).', '1:11-12: error: integer expected (got 2.5)'],
        ['p(2). a(X&1.5) :- p(X).', 'integer expected (got 1.5)'],
        ['p(1.5). a(~X) :- p(X).', 'integer expected (got 1.5)'],
        ['p(2.5). a(X) :- p(Y), X = 1..Y.', 'integer expected (got 2.5)'],
        ['p(2.55). a(X) :- p(Y), X = 1.0..Y.', 'bound 2.55 has more digits'],
        ['#const k = 7.5\\2. a(k).', 'integer expected (got 7.5)'],
    ])('refuses what is not defined for decimals: %s', async (program, message) => {
        const result = await run(program, 1, []) as { Result: string, Error: string };
        expect(result.Result).toBe('ERROR');
        expect(result.Error).toContain(message);
        expect((await calls.search_model('p(2;2.5). a(X\\2) :- p(X), X = @int(X). b(2**3,7\\2).')).sort())
            .toEqual(['a(0)', 'b(8,1)', 'p(2)', 'p(2.5)']);
    });

    it('reports errors with a readable message, and goes on', async () => {
        for (const [program, options, message] of [
            ['syntax error', [], 'expected one of'],
            ['a.', ['--no-such-option'], 'no-such-option'],
            ['#script (lua)\nfunction f() error("boom") end\n#end.\na(@f()).', [], 'error calling f: <lua>:2: boom'],
        ] as [string, string[], string][]) {
            const result = await run(program, 1, options) as { Result: string, Error: string };
            expect(result.Result).toBe('ERROR');
            expect(result.Error).toContain(message);
            expect(await calls.search_model('b.')).toEqual(['b']);
        }
    });
});
