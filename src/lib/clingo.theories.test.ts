// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from './clingo6/clingo.js';
import clingo64 from './clingo6/clingo64.js';
import clingo_dl from './clingo6/clingo-dl.js';
import clingo_dl64 from './clingo6/clingo-dl64.js';
import clingcon from './clingo6/clingcon.js';
import clingcon64 from './clingo6/clingcon64.js';
import clingo_lpx from './clingo6/clingo-lpx.js';
import clingo_lpx64 from './clingo6/clingo-lpx64.js';
import { type ClingoResult, init, type RunFunction } from '$lib/clingo.module';
import { ClingoCalls } from '$lib/core/clingo';
import { to_clingo_6 } from '$lib/core/clingo6';
import { to_clingo_5 } from '$lib/core/templates';
import { take_cost, take_exact_cost, theory_of } from '$lib/core/theories';
import { HOW_TO_USE_TEMPLATES } from '$lib/operations/@preview/@LLMs/trial';

const JOBS = `task(a;b). duration(a,3). duration(b,2).
&diff{ 0 - start(T) } <= 0 :- task(T).
&diff{ end(T) - start(T) } = D :- duration(T,D).
{before(a,b); before(b,a)} = 1.
&diff{ end(T) - start(S) } <= 0 :- before(T,S).
#show before/2.
`;
const A_FIRST = ['__value__(end(a),3)', '__value__(end(b),5)', '__value__(start(a),0)', '__value__(start(b),3)', 'before(a,b)'];
const B_FIRST = ['__value__(end(a),5)', '__value__(end(b),2)', '__value__(start(a),2)', '__value__(start(b),0)', 'before(b,a)'];

describe.each([['clingo', clingo, clingo_dl], ['clingo with 64-bit addresses', clingo64, clingo_dl64]])('difference constraints in %s', (_name, factory, with_dl) => {
    let run: RunFunction;
    let calls: ClingoCalls;
    let loaded = 0;

    beforeAll(async () => {
        run = await init(factory, { theories: { dl: async () => { loaded++; return { factory: with_dl }; } } });
        calls = new ClingoCalls(run);
    });
    const models = async (program: string) => (await calls.search_models(program, 0, false)).map(atoms => atoms.sort());
    const values = async (program: string) => {
        const found = await models(`${program}\n#show.`);
        expect(found).toHaveLength(1);
        return found[0].map((atom: string) => /^__value__\((.*)\)$/.exec(atom)![1]).join(' ');
    };
    const error = async (program: string) => ((await run(program)) as { Error?: string }).Error ?? 'no error';

    it('loads clingo-dl once, and only for programs that need it', async () => {
        expect(await models('p(1.5). q("&diff{ x }"). % &diff{ x }')).toEqual([['p(1.5)', 'q("&diff{ x }")']]);
        expect(loaded).toBe(0);
        expect((await models(JOBS)).sort()).toEqual([A_FIRST, B_FIRST]);
        expect((await models(JOBS)).sort()).toEqual([A_FIRST, B_FIRST]);
        expect(loaded).toBe(1);
    });

    it('gives the values in all the ways to call clingo, but not in consequences', async () => {
        expect((await calls.search_model(JOBS)).some((atom: string) => atom.startsWith('__value__('))).toBe(true);
        expect((await calls.search_optimal_models(`${JOBS} :~ before(a,b). [1.5]`, 0, false, 'cost')).map(atoms => atoms.sort()))
            .toEqual([[...B_FIRST, 'cost((0.0,))'].sort()]);
        expect((await calls.brave_consequences(JOBS)).sort()).toEqual(['before(a,b)', 'before(b,a)']);
        expect(await calls.cautious_consequences(JOBS)).toEqual([]);
        await expect(calls.reify_program(JOBS)).rejects.toThrow('cannot be reified');
    });

    it('does not repeat a value of the input', async () => {
        expect(await models('__value__(x,3). &diff{ 0 - x } <= -3.')).toEqual([['__value__(x,3)']]);
    });

    it('calculates exactly with decimals', async () => {
        expect(await values('&diff{ x - 0 } >= 0.1. &diff{ y - x } >= 0.2. &diff{ y - 0 } <= 0.3.')).toBe('x,0.1 y,0.3');
        expect(await values('d(1.5). &diff{ 0 - x } <= -D*2 :- d(D). &diff{ y - x } >= D/7 :- d(D).')).toBe('x,3.0 y,3.2142857143');
        expect(await values('&diff{ x - 0 } <= -0.05.')).toBe('x,-0.05');
        // the variables have the digits of the most precise constant: with integers only, they are integers
        expect(await values('&diff{ x - 0 } > 2. &diff{ y - 0 } > 2.25.')).toBe('x,2.01 y,2.26');
        expect(await values('p(2.25). &diff{ x - 0 } > 2.')).toBe('x,3');
        expect(await values('d(1.5). &diff{ start(D) - 0 } >= 4 :- d(D).')).toBe('start(1.5),4');
        expect(await models('{a}. &diff{ x - 0 } <= 1.5 :- a. b :- &diff{ x - 0 } <= 1.5. &diff{ x - 0 } >= 1.5. #show a/0. #show b/0.'))
            .toEqual(expect.arrayContaining([['__value__(x,1.5)', 'a', 'b'], ['__value__(x,1.6)']]));
    });

    it('gives the same answers with decimals and with integers that are 100 times larger', async () => {
        let seed = 1;
        const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
        for (let i = 0; i < 60; i++) {
            const lines: ((number: (x: number) => string) => string)[] = [() => '{a(1..3)}. #show a/1. #show b/1.'];
            for (let k = 0; k < 9; k++) {
                const [x, y] = [`x(${random(4)})`, random(4) ? `x(${random(4)})` : '0'];
                const relation = ['<=', '>=', '<', '>', '=', '!='][random(6)];
                const constant = random(1201) - 600;
                const atom = (number: (x: number) => string) => `&diff{ ${x} - ${y} } ${relation} ${number(constant)}`;
                const body = `${random(2) ? 'not ' : ''}a(${1 + random(3)})`;
                lines.push([(n) => `${atom(n)} :- ${body}.`, (n) => `b(${k}) :- ${atom(n)}.`, (n) => `:- ${body}, not ${atom(n)}.`][random(3)]);
            }
            const decimal = lines.map(line => line(x => (x / 100).toFixed(2))).join('\n') + '\n&diff{ digits - 0 } >= 0.01.';
            const integer = lines.map(line => line(x => `${x}`)).join('\n') + '\n&diff{ digits - 0 } >= 1.';
            const scaled = (await models(decimal)).map(atoms => atoms.map((atom: string) => atom.replace(/^(__value__\(.*,)(-?[\d.]+)\)$/,
                (_, start, value) => `${start}${Math.round(Number(value) * 100)})`)).sort());
            expect({ decimal, found: scaled.map(x => x.join(' ')).sort() })
                .toEqual({ decimal, found: (await models(integer)).map(x => x.join(' ')).sort() });
        }
    }, 60000);

    it.each([
        ['&diff{ x - 0 } >= 2000000000. &diff{ y - 0 } >= 0.0000000001.', 'too large'],
        ['&diff{ x(X) - 0 } >= 90000000 :- X = 1..2. &diff{ y - 0 } >= 0.0000000001.', 'too large'],
        ['&diff{ 0 - x } <= -3000000000.', 'number out of range'],
        ['&diff{ x - 0 } <= 7.5\\2.', 'not defined for decimals'],
        ['&diff{ 0.5*x - 0 } <= 1.', 'only constraints of form'],
        ['&diff{ x - y - z } <= 1.', 'only constraints of form'],
        ['__theory__(dl, "--minimize-variable=x"). &diff{ 0 - x } <= 0.', 'write &minimize{ x }, in Optimize'],
        ['&diff{ 0 - x } <= 0. &diff{ 0 - y } <= 0. &minimize{ x; y }.', 'only one variable'],
        ['&diff{ 0 - x } <= 0. &minimize{ 2*x }.', 'only one variable'],
        ['&diff{ 0 - x } <= 0. &minimize{ x }. &minimize{ y }.', 'only one variable'],
        ['{a}. &diff{ 0 - x } <= 0. &minimize{ x : a }.', 'have to be facts'],
        ['&diff{ 0 - x } <= 0. &minimize{ z }.', 'variable to minimize not found'],
        ['{a}. &diff{ 0 - x } <= 0. &minimize{ x }. :~ a. [1]', 'cannot be used together with'],
        ['__theory__(dl, "--foo"). a.', 'does not accept the option --foo'],
        ['a.\nb :- &diff{ x - 0 <= 3.', '<string>:2:'],
        ['__theory__(dl). &diff{ x - 0 } <= 1. &sum{ x } <= 3.', 'atom definition not found `sum/0`'],
        ['__theory__(dl). __theory__(clingcon). a.', 'use only one of them'],
        ['&sum{ x } <= 3.', 'Cannot load clingcon'],
    ])('refuses %s', async (program, message) => {
        expect(await error(program)).toContain(message);
        expect(await values('&diff{ 0 - x } <= -3.')).toBe('x,3');
    });

    it('gives only the values of the variables that are shown', async () => {
        const program = 't(1..2). &diff{ 0 - s(T) } <= -T :- t(T). &diff{ 0 - e(T) } <= -9 :- t(T). &diff{ 0 - x } <= -4.';
        expect(await values(`${program} &show{ x; s/1 }.`)).toBe('s(1),1 s(2),2 x,4');
        expect(await values(`${program} &show{ e(T) : t(T), T > 1 }.`)).toBe('e(2),9');
        expect(await models(`${program} &show{ }. #show.`)).toEqual([[]]);
        expect(await error(`${program} &show{ s(T)/1 : t(T) }.`)).toContain('expected &show{ name/arity }');
        expect(await error(`{a}. ${program} &show{ x : a }.`)).toContain('have to be facts');
    });

    it('minimizes a variable, also with decimals', async () => {
        const best = async (program: string, number = 1) => (await calls.search_optimal_models(program, number, false, 'cost')).map(atoms => atoms.sort());
        const jobs = `${JOBS} &diff{ end(T) - total } <= 0 :- task(T). &minimize{ total }. &show{ total }.`;
        expect(await best(jobs)).toEqual([[expect.stringMatching(/^__value__\(total,5\)$/), expect.stringMatching(/^before/), 'cost((5,))']]);
        expect((await best(jobs, 0)).sort()).toEqual([['__value__(total,5)', 'before(a,b)', 'cost((5,))'], ['__value__(total,5)', 'before(b,a)', 'cost((5,))']]);
        expect((await calls.brave_consequences(jobs)).sort()).toEqual(['before(a,b)', 'before(b,a)']);
        expect((await calls.cautious_consequences(`${jobs} &diff{ start(b) - start(a) } <= -1.`))).toEqual(['before(b,a)']);
        expect(await best(`${jobs} &diff{ 0 - start(a) } <= -0.25.`, 0)).toEqual([['__value__(total,5.0)', 'before(b,a)', 'cost((5.0,))']]);
        expect(await best(`${jobs} &diff{ 0 - total } <= -1000000000.`)).toEqual([[expect.any(String), expect.any(String), 'cost((1000000000,))']]);
        expect(await best('&diff{ 0 - x } <= 70000. &minimize{ x }.')).toEqual([['__value__(x,-70000)', 'cost((-70000,))']]);
        await expect(calls.search_optimal_models(`${jobs} &diff{ total - 0 } <= 4.`, 1, true)).rejects.toThrow('found 0');
        await expect(calls.cautious_consequences(`${jobs} &diff{ total - 0 } <= 4.`)).rejects.toThrow('NO MODEL');
        for (const difference of ['0', '0.5']) {
            await expect(best(`&diff{ x - y } <= ${difference}. &minimize{ x }.`)).rejects.toThrow('has no smallest value');
        }
        // without Optimize, each model is better than the previous one, as with #minimize
        const costs = (await calls.search_models('1 {n(1..9)} 1. &diff{ x - 0 } >= N :- n(N). &minimize{ x }. #show.', 0, false)).map(atoms => Number(/\d+/.exec(atoms[0])![0]));
        expect(costs.at(-1)).toBe(1);
        expect(costs).toEqual([...costs].sort((a, b) => b - a));
        expect(await calls.search_models('1 {n(1..9)} 1. &diff{ x - 0 } >= N :- n(N). &minimize{ x }.', 1, true)).toHaveLength(1);
    });

    it('gives models that improve, if the best ones are not asked', async () => {
        const program = '{a}. &diff{ 0 - x } <= -30 :- not a. &diff{ 0 - x } <= -20. &minimize{ x }.';
        expect(await calls.search_models(program, 0, false)).toEqual([['__value__(x,30)'], ['a', '__value__(x,20)']]);
        expect(await calls.search_models(program, 2, true)).toHaveLength(2);
        expect(await calls.search_models(program, 1, true)).toEqual([['__value__(x,30)']]);
        expect(await run(program, 0)).toMatchObject({ Result: 'SATISFIABLE', Models: { Costs: [20] } });
    });

    it('refuses &minimize in incremental programs, where &show works', async () => {
        const program = '#include <incmode>. &diff{ 0 - x } <= -1. &diff{ 0 - y } <= -2.';
        expect(await error(`${program} &minimize{ x }.`)).toContain('&minimize is not supported with incremental solving');
        expect(await models(`${program} &show{ x }. #show.`)).toEqual([['__value__(x,1)']]);
    });

    it('minimizes as trying all the orders', async () => {
        let seed = 3;
        const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
        for (let i = 0; i < 40; i++) {
            const unit = i % 2 ? 0.5 : 1;
            const task = Array.from({ length: 4 }, () => ({ duration: (1 + random(9)) * unit, from: random(12) * unit }));
            const write = (x: number) => i % 2 ? x.toFixed(1) : `${x}`;
            const program = task.map(({ duration, from }, t) => `task(${t},${write(duration)},${write(from)}).`).join(' ') +
                ' 1 {b(S,T); b(T,S)} 1 :- task(S,_,_), task(T,_,_), S < T. &diff{ 0 - s(T) } <= -F :- task(T,_,F).' +
                ' &diff{ s(S) - s(T) } <= -D :- b(S,T), task(S,D,_). &diff{ s(T) - end } <= -D :- task(T,D,_). &minimize{ end }. &show{ }. #show b/2.';
            const orders: number[][] = [[]].flatMap(function add(order: number[]): number[][] {
                return order.length === 4 ? [order] : [0, 1, 2, 3].filter(t => !order.includes(t)).flatMap(t => add([...order, t]));
            });
            const ends = orders.map(order => ({ order, end: order.reduce((time, t) => Math.max(time, task[t].from) + task[t].duration, 0) }));
            const best = Math.min(...ends.map(({ end }) => end));
            const expected = ends.filter(({ end }) => end === best).map(({ order }) =>
                [...order.flatMap((t, k) => order.slice(k + 1).map(u => `b(${t},${u})`)), `cost((${write(best)},))`].sort().join(' ')).sort();
            expect({ program, found: sorted(await calls.search_optimal_models(program, 0, false, 'cost')) }).toEqual({ program, found: expected });
            expect(expected, program).toContain(sorted(await calls.search_optimal_models(program, 1, false, 'cost'))[0]);
        }
    }, 60000);

    it('counts the models with a constraint in a body, as in the documentation', async () => {
        const program = 'task(a,1). &diff{ 0 - start(T) } <= 0 :- task(T,D). late(T) :- &diff{ start(T) - 0 } >= 2, task(T,D). #show late/1.';
        expect((await models(program)).map(atoms => [...atoms].sort().join(' ')).sort()).toEqual(['__value__(start(a),0)', '__value__(start(a),2) late(a)']);
    });

    it('accepts the options of clingo-dl', async () => {
        expect(await values('__theory__(dl, "--propagate=full", "--dl-heuristic=min"). &diff{ 0 - x } <= -3.')).toBe('x,3');
    });

    it('checks the options also without rules, and keeps them in an expanded program', async () => {
        expect(await error('__theory__(dl, "--foo").')).toContain('does not accept the option --foo');
        const expanded: string = await calls.expand_templates('__theory__(dl). __template__("t"). __theory__(dl, "--rdl"). &diff{ 0 - x } <= "-1.5". __end__. __apply_template__("t"). __apply_template__("t").');
        expect(expanded.split('\n').filter(rule => rule.startsWith('__theory__'))).toEqual(['__theory__(dl,"--rdl").']);
        expect(await values(expanded)).toBe('x,"1.5"');
    });

    it('solves long paths of facts, in any order, without quadratic times', async () => {
        for (const path of ['&diff{ x(N) - x(N+1) } <= -1 :- n(N). &diff{ 0 - x(1) } <= 0.', '&diff{ x(N+1) - x(N) } <= -1 :- n(N). &diff{ 0 - x(50001) } <= 0.']) {
            const found = (await models(`n(1..50000). ${path} #show.`))[0];
            expect(found).toHaveLength(50001);
            expect(found.some((atom: string) => atom.endsWith(',50000)'))).toBe(true);
        }
    }, 12000);     // it was more than 20 seconds

    it('accepts what the assistants are told to write', async () => {
        const [rule, no_negative] = HOW_TO_USE_TEMPLATES.match(/`&diff[^`]*`/g)!.map(code => code.slice(1, -1));
        expect(await values(`task(a;b). before(a,b). duration(a,3). ${rule} ${no_negative}`)).toBe('start(a),0 start(b),3');
    });

    it('says that clingo-dl cannot be loaded, and tries again', async () => {
        let fails = true;
        const other = await init(factory, { theories: { dl: async () => {
            if (fails) throw new Error('offline');
            return { factory: with_dl };
        } } });
        expect(await other('&diff{ 0 - x } <= -3.')).toMatchObject({ Result: 'ERROR', Error: expect.stringContaining('Cannot load clingo-dl') });
        fails = false;
        expect((await other('&diff{ 0 - x } <= -3.') as ClingoResult).Call[0].Witnesses![0].Value).toEqual(['__value__(x,3)']);
    });
});

/** The atoms of the models, sorted. */
const sorted = (models: string[][]) => models.map(atoms => [...atoms].sort().join(' ')).sort();

describe.each([['clingo', clingo, clingcon], ['clingo with 64-bit addresses', clingo64, clingcon64]])('constraints on integers in %s', (_name, factory, with_clingcon) => {
    let run: RunFunction;
    let calls: ClingoCalls;
    let warnings: string[] = [];

    beforeAll(async () => {
        run = await init(factory, { theories: { clingcon: async () => ({ factory: with_clingcon }) } });
        calls = new ClingoCalls(run, found => warnings.push(...found.map(warning => warning.message)));
    });
    const models = async (program: string, number = 0) => sorted(await calls.search_models(program, number, false));
    const optimal = async (program: string, number = 1) => sorted(await calls.search_optimal_models(program, number, false, 'cost'));
    const error = async (program: string, ...args: [number?, string[]?]) => ((await run(program, ...args)) as { Error?: string }).Error ?? 'no error';

    it('finds the best values in incremental programs', async () => {
        for (const domain of ['0..20', '-1000000..20']) {
            const program = (steps: number) => `#include <incmode>. &dom{ ${domain} } = x. &maximize{ x }. #program check(t). :- query(t), t < ${steps}. #show.`;
            expect(sorted(await calls.search_optimal_models(program(0), 0, false)), domain).toEqual(['__value__(x,20)']);
            expect(sorted(await calls.search_optimal_models(program(2), 1, false)), domain).toEqual(['__value__(x,20)']);
            if (domain !== '0..20') {
                await expect(calls.search_optimal_models(program(2), 0, false)).rejects.toThrow('ask for 1 model');
            }
        }
    }, 20000);

    it('solves long chains of constraints', async () => {
        const chain = (n: number) => `n(1..${n}). &dom{ 0..60000 } = x(N) :- n(N). &sum{ x(N+1); 1 } <= x(N) :- n(N), N < ${n}. &show{ x(1) }. #show.`;
        const [found] = await calls.search_models(chain(20000), 1, true);
        expect(Number(/,(\d+)\)$/.exec(found[0])![1])).toBeGreaterThanOrEqual(19999);
        await expect(calls.search_models(chain(60002), 1, true)).rejects.toThrow('found 0');
    }, 60000);

    it('gives a model for each assignment', async () => {
        expect(await models('{a}. &dom{ 1..3 } = x. &sum{ 2*x } <= 3 :- a. b :- &sum{ x } >= 3.')).toEqual(
            ['__value__(x,1)', '__value__(x,1) a', '__value__(x,2)', '__value__(x,3) b']);
        expect(await models('&dom{ 1..2 } = x(I) :- I = 1..2. &distinct{ x(1); x(2) }.')).toEqual(['__value__(x(1),1) __value__(x(2),2)', '__value__(x(1),2) __value__(x(2),1)']);
        expect(await models('&dom{ 0..3 } = x. &dom{ 0..3 } = y. &nsum{ x*y } = 6. &diff{ x - y } < 0.')).toEqual(['__value__(x,2) __value__(y,3)']);
        expect(await models('&dom{ 0..1 } = x. &dom{ 0..1 } = y. &disjoint{ x@1; y@1 }. &show{ x }.')).toEqual(['__value__(x,0)', '__value__(x,1)']);
    });

    it('gives optimal models, with their cost', async () => {
        const program = '&dom{ 0..3 } = x. &dom{ 0..3 } = y. &sum{ x; y } >= 2. &minimize{ x; y }.';
        expect(await optimal(program)).toHaveLength(1);
        expect(await optimal(program, 0)).toEqual([0, 1, 2].map(x => `__value__(x,${x}) __value__(y,${2 - x}) cost((2,))`));
        expect(await optimal('&dom{ 0..9 } = x. &maximize{ 2*x }.')).toEqual(['__value__(x,9) cost((-18,))']);
        expect(await optimal('{a}. &dom{ 0..9 } = x. &sum{ x } >= 5 :- not a. &minimize{ x@2 }. #minimize{ 3@1 : a }.')).toEqual(['__value__(x,0) a cost((0,3))']);
    });

    it('gives an optimal model also if the variables have many values', async () => {
        warnings = [];
        const program = '&dom{ 0..900000 } = x(I) :- I = 1..3. &sum{ x(I) : I = 1..3 } >= 1000. &sum{ x(2) } >= 7.';
        expect(await optimal(`${program} &minimize{ 5*x(1); 3*x(2); 4*x(3) }.`)).toEqual(['__value__(x(1),0) __value__(x(2),1000) __value__(x(3),0) cost((3000,))']);
        expect(await optimal(`${program} &minimize{ x(2)@7; x(3)@3 }.`)).toEqual(['__value__(x(1),993) __value__(x(2),7) __value__(x(3),0) cost((7,0))']);
        expect(await optimal(`{a}. &sum{ x(1) } <= 100 :- not a. ${program} &maximize{ x(1) }.`)).toEqual([expect.stringContaining('__value__(x(1),900000)')]);
        // the first models that are found are far from the optimal one
        expect(await optimal('&dom{ 0..100000 } = x. &dom{ 0..100000 } = y. &sum{ x; y } = 100000. &sum{ 3*x; -7*y } >= 11. &minimize{ x; -1*y }.')).toEqual(['__value__(x,70002) __value__(y,29998) cost((40004,))']);
        expect(warnings).toEqual([]);
        await expect(calls.search_optimal_models(`${program} &sum{ x(1) } < 0. &minimize{ x(1) }.`, 1, true)).rejects.toThrow('Expecting 1 optimal models, found 0');
        const many = '{a; b}. &dom{ 0..800000 } = x. &sum{ x } >= 30 :- not a. &sum{ x } >= 20. &minimize{ x }.';
        expect(await optimal(many, 0)).toEqual(['__value__(x,20) a b cost((20,))', '__value__(x,20) a cost((20,))']);
        expect(await optimal(many, 1)).toEqual([expect.stringContaining('__value__(x,20) a')]);
        expect((await calls.cautious_consequences(many)).sort()).toEqual(['a']);
        expect((await calls.brave_consequences(many)).sort()).toEqual(['a', 'b']);
        await expect(calls.brave_consequences(`${many} &sum{ x } <= 10.`)).rejects.toThrow('NO MODEL');
        // weak constraints have a level of their own, or are added to the same one
        expect(await optimal(`${many} :~ a. [3@2] :~ b. [1@1]`, 0)).toEqual(['__value__(x,30) cost((0,0,30))']);
        expect(await optimal(`${many} :~ a. [3]`, 0)).toEqual(['__value__(x,20) a b cost((23,))', '__value__(x,20) a cost((23,))']);
        await expect(calls.search_optimal_models(`${many} :~ a. [1.5]`, 1, false)).rejects.toThrow('only integers are supported, but 1.5 is not');
        // as in clingo, what is not a number does not count
        expect(await optimal(`${many} :~ a. ["y"] :~ a. [y] :~ a. [1@z]`, 0)).toEqual(['__value__(x,20) a b cost((20,))', '__value__(x,20) a cost((20,))']);
        // also without asking for the best ones
        expect((await calls.search_models(`${many} :~ a. [3]`, 0, false)).at(-1)!.sort()).toEqual(expect.arrayContaining(['__value__(x,20)', 'a']));
        // the cost is not an atom of the models
        expect((await calls.search_models(many, 3, false)).flat().filter((atom: string) => atom.startsWith('__csp'))).toEqual([]);
    });

    it('gives consequences without values, and does not reify', async () => {
        const program = '{a; b}. &dom{ 0..3 } = x. &sum{ x } > 3 :- not a. c :- &sum{ x } >= 0.';
        expect((await calls.cautious_consequences(program)).sort()).toEqual(['a', 'c']);
        expect((await calls.brave_consequences(program)).sort()).toEqual(['a', 'b', 'c']);
        await expect(calls.reify_program(program)).rejects.toThrow('cannot be reified');
    });

    it.each([
        ['&sum{ x } <= 3.5.', 'only integers are supported, but 3.5 is not'],
        ['&sum{ x } <= -3.5.', 'only integers are supported, but 3.5 is not'],
        ['&sum{ 1.5*x } <= 3.', 'only integers are supported, but 1.5 is not'],
        ['&sum{ x*1.5 } <= 3.', 'only integers are supported, but 1.5 is not'],
        ['&sum{ x; 1.5 } <= 3.', 'only integers are supported, but 1.5 is not'],
        ['d(0.5). a :- &sum{ x } <= D, d(D).', 'only integers are supported, but 0.5 is not'],
        ['&dom{ 0.5 } = x.', 'only integers are supported, but 0.5 is not'],
        ['&dom{ 1..2.5 } = x.', 'only integers are supported, but 2.5 is not'],
        ['&minimize{ 0.5*x }.', 'only integers are supported, but 0.5 is not'],
        ['&minimize{ x@1.5 }.', 'only integers are supported, but 1.5 is not'],
        ['&distinct{ x; 1.5 }.', 'only integers are supported, but 1.5 is not'],
        ['&disjoint{ x@1.5; y@2 }.', 'only integers are supported, but 1.5 is not'],
        ['&diff{ x - y } <= 1.5. &dom{ 1..2 } = x.', 'only integers are supported, but 1.5 is not'],
        ['&nsum{ x*y } <= 1.5.', 'only integers are supported, but 1.5 is not'],
        ['&sum{ x } <= 1.5+2.', 'integers'],
        ['&sum{ x } >= 2000000000.', 'value out of range'],
        ['&sum{ x } >= 3000000000.', 'out of range'],
        ['&sum{ x*y } <= 3.', 'only linear sum constraints'],
        ['__theory__(clingcon, "--foo"). a.', 'clingcon does not accept the option --foo'],
        ['a.\nb :- &sum{ x <= 3.', '<string>:2:'],
        ['&diff{ x - 0 } <= 1.', 'Cannot load clingo-dl'],
    ])('refuses %s', async (program, message) => {
        expect(await error(program)).toContain(message);
        expect(await models('&dom{ 3 } = x(1.5).')).toEqual(['__value__(x(1.5),3)']);
    });

    it('accepts the options of clingcon', async () => {
        const program = '&dom{ 0..90000 } = x. &sum{ x } >= 41. &minimize{ x }.';
        for (const option of ['--opt-scheme=bisect', '--translate-opt=max', '--order-heuristic=max-chain', '--propagate-hall', '--sign-value=+', '--min-int=-5']) {
            expect(await optimal(`__theory__(clingcon, "${option}"). ${program}`), option).toEqual(['__value__(x,41) cost((41,))']);
        }
    });

    it('accepts what the assistants are told to write', async () => {
        const [domain, sum, distinct, disjoint] = HOW_TO_USE_TEMPLATES.match(/`&(dom|sum|distinct|disjoint)[^`]*`/g)!.map(code => code.slice(1, -1));
        expect(await models(`product(chair,9). hours(chair,2). time(3). ${domain} ${sum} #show.`)).toEqual(['__value__(made(chair),0)', '__value__(made(chair),1)']);
        expect(await models(`item(a;b). task(a,2). task(b,1). ${distinct} ${disjoint} &dom{ 0 } = place(a). &dom{ 0..1 } = place(b). &dom{ 0 } = start(b). &dom{ 0..2 } = start(a). #show.`))
            .toEqual([1, 2].map(x => `__value__(place(a),0) __value__(place(b),1) __value__(start(a),${x}) __value__(start(b),0)`));
    });

    it('gives the same answers as trying all the values', async () => {
        let seed = 7;
        const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
        const RELATIONS: Record<string, (x: number, y: number) => boolean> = { '<=': (x, y) => x <= y, '>=': (x, y) => x >= y, '<': (x, y) => x < y, '>': (x, y) => x > y, '=': (x, y) => x === y, '!=': (x, y) => x !== y };
        for (let i = 0; i < 80; i++) {
            const constraints = Array.from({ length: 4 }, () => ({ factors: [0, 0, 0].map(() => random(9) - 4), relation: Object.keys(RELATIONS)[random(6)], bound: random(21) - 8, atom: random(3) }));
            const costs = [0, 0, 0].map(() => random(7) - 3);
            const sum = (factors: number[]) => factors.map((factor, j) => `${factor}*x(${j})`).join('; ');
            const program = '{a(0..2)}. #show a/1. &dom{ 0..3 } = x(I) :- I = 0..2.\n' + constraints.map(({ factors, relation, bound, atom }, k) =>
                k % 2 ? `:- a(${atom}), &sum{ ${sum(factors)} } ${relation} ${bound}.` : `&sum{ ${sum(factors)} } ${relation} ${bound} :- a(${atom}).`).join('\n');
            const expected: { atoms: string, cost: number }[] = [];
            for (let code = 0; code < 8 * 64; code++) {
                const chosen = [0, 1, 2].filter(j => code >> j & 1), x = [3, 5, 7].map(shift => code >> shift & 3);
                const total = (factors: number[]) => factors.reduce((result, factor, j) => result + factor * x[j], 0);
                if (constraints.every(({ factors, relation, bound, atom }, k) => !chosen.includes(atom) || RELATIONS[relation](total(factors), bound) === (k % 2 === 0))) {
                    expected.push({ atoms: [...x.map((value, j) => `__value__(x(${j}),${value})`), ...chosen.map(j => `a(${j})`)].join(' '), cost: total(costs) });
                }
            }
            expect({ program, found: await models(program) }).toEqual({ program, found: expected.map(({ atoms }) => atoms).sort() });
            const best = Math.min(...expected.map(({ cost }) => cost));
            const best_ones = expected.filter(({ cost }) => cost === best).map(({ atoms }) => `${atoms} cost((${best},))`).sort();
            const objective = `${program}\n&minimize{ ${sum(costs)} }.`;
            expect({ objective, found: await optimal(objective, 0) }).toEqual({ objective, found: best_ones });
            // the same, by the objective of clingcon instead of that of clingo
            const [found] = await optimal(`__theory__(clingcon, "--translate-opt=0"). ${objective}`);
            expect(best_ones, objective).toContain(found);
            const native = `__theory__(clingcon, "--translate-opt=0"). ${objective}`;
            expect({ native, found: await optimal(native, 0) }).toEqual({ native, found: best_ones });
            // with weak constraints: the same weight is paid once for the same terms
            const [w, p] = [random(5) - 2, random(3) - 1];
            const weak = `:~ a(0). [${w}@${p},x] :~ a(1). [${w}@${p},x] #maximize{ 2@${p},I : a(I) }. #minimize{ 1@0,y }.`;
            const paid = (atoms: string) => (/a\([01]\)/.test(atoms) ? w : 0) - 2 * (atoms.match(/ a\(/g)?.length ?? 0);
            const levels = [...new Set([p, 0])].sort((x, y) => y - x);
            const all = expected.map(({ atoms, cost }) => ({ atoms, costs: levels.map(level => (level === 0 ? cost + 1 : 0) + (level === p ? paid(atoms) : 0)) }))
                .sort((x, y) => x.costs[0] - y.costs[0] || (x.costs[1] ?? 0) - (y.costs[1] ?? 0));
            const best_with_weak = all.filter(({ costs }) => `${costs}` === `${all[0]?.costs}`).map(({ atoms, costs }) => `${atoms} cost((${costs}${costs.length > 1 ? '' : ','}))`).sort();
            expect({ native, weak, found: await optimal(`${native} ${weak}`, 0) }).toEqual({ native, weak, found: best_with_weak });
            if (expected.length > 0) {
                const atoms = best_with_weak.map(x => x.split(' ').filter(atom => atom.startsWith('a(')));
                expect((await calls.brave_consequences(`${native} ${weak}`)).sort()).toEqual([...new Set(atoms.flat())].sort());
                expect((await calls.cautious_consequences(`${native} ${weak}`)).sort()).toEqual(atoms.reduce((x, y) => x.filter(atom => y.includes(atom))));
            }
        }
    }, 60000);
});

it('reads programs with a very long string', () => {
    const text = `p("${'a\\"'.repeat(5_000_000)}${'b'.repeat(20_000_000)}").`;
    expect(theory_of(`${text} &diff{ 0 - x } <= -3.`)).toBe('dl');
    expect(theory_of(`${text} % &diff{ 0 - x } <= -3.`)).toBe(undefined);
    expect(to_clingo_6(`${text} a :- not b(_).`)).toBe(`${text} a :- not b(*).`);
    expect(to_clingo_5(text)).toBe(text);
}, 30000);

it('knows which programs need a theory', () => {
    const programs: [ReturnType<typeof theory_of>, string[]][] = [
        ['dl', ['&diff{ x - y } <= 1.', 'a :- not &diff { x - y } <= 1.', ':- & diff\n{ x-y } > 1.', '__theory__(dl).', 'a. __theory__( dl, "--rdl" ).', '__theory__(dl). &sum{ x } <= 1.',
            '&diff{ x - y } <= 1. % &sum{ x } <= 1.', '&diff{ x - y } <= 1. &minimize{ x }. &show{ x/0 }.']],
        ['clingcon', ['&sum{ x } <= 1.', '&sum{ x } <= 1. &diff{ x - y } <= 1.', '&dom { 1..2 } = x.', 'a :- not &sum(){ x } <= 1.', '&show{ x }.', '&minimize{ x }.', '&diff{ x - y } <= 1. &maximize{ x }.', '__theory__(clingcon).', '__theory__(clingcon). &diff{ x - y } <= 1.']],
        ['lpx', ['__theory__(lpx). &sum{ x } <= 1.', '&int{ x }. &sum{ x } <= 1.', '&int { x }. &diff{ x - y } <= 1.']],
        [undefined, ['a.', '% &diff{ x - y } <= 1.', '%* &sum{ x } *% a.', 'a("&diff{ x }").', '&different{ x } <= 1.', '&summary{ x } <= 1.', '&sum(a){ x } <= 1.', 'x__theory__(dl).',
            '#theory t { term { - : 1, binary, left }; &diff/0 : term, {<=}, term, any }. &diff{ x - y } <= 1.',
            '#theory t { term { + : 1, binary, left }; &sum/0 : term, {<=}, term, any; &show /0: term, directive }. &sum{ x } <= 1. &show{ x }.']],
    ];
    for (const [theory, of_theory] of programs) {
        for (const program of of_theory) {
            expect(theory_of(program), program).toBe(theory);
        }
    }
    expect(theory_of('__apply_template__("t").', '__template__("t").\n__theory__(dl).\n__end__.')).toBe('dl');
});

describe.each([['clingo', clingo, clingo_lpx], ['clingo with 64-bit addresses', clingo64, clingo_lpx64]])('linear constraints in %s', (_name, factory, with_lpx) => {
    let run: RunFunction;
    let calls: ClingoCalls;
    let warnings: string[] = [];

    beforeAll(async () => {
        run = await init(factory, { theories: { lpx: async () => ({ factory: with_lpx }) } });
        calls = new ClingoCalls(run, found => warnings.push(...found.map(warning => warning.message)));
    });
    const LPX = '__theory__(lpx). ';
    const models = async (program: string, number = 0) => sorted(await calls.search_models(LPX + program, number, false));
    const optimal = async (program: string, number = 0) => sorted(await calls.search_optimal_models(LPX + program, number, false, 'cost'));
    const error = async (program: string, ...args: [number?, string[]?]) => ((await run(LPX + program, ...args)) as { Error?: string }).Error ?? 'no error';
    const BEST = ['--opt-mode=optN'];

    it('gives the values as exact fractions, and as numbers', async () => {
        const values: [string, string][] = [['3*x = 1', '"1/3",0.3333333333'], ['3*x = -2', '"-2/3",-0.6666666667'], ['2*x = 5', '"5/2",2.5'], ['x = 7', '"7",7'], ['x = -7', '"-7",-7'],
            ['x = 0', '"0",0'], ['x = "2147483648"', '"2147483648",2147483648'], ['x = "123456789012345678901234567890"', '"123456789012345678901234567890",123456789012345678901234567890'],
            ['1000000007*x = 1', '"1/1000000007",0.000000001'], ['1000000007*x = -1', '"-1/1000000007",-0.000000001'], ['"99999999999"*x = 1', '"1/99999999999",0.0'], ['"99999999999"*x = -1', '"-1/99999999999",0.0'],
            ['"99999999999"*x = "99999999998"', '"99999999998/99999999999",1.0'], ['8*x = 1', '"1/8",0.125']];
        for (const [constraint, value] of values) {
            const [variable, bound] = constraint.split(' = ');
            expect(await models(`&sum{ ${variable} } = ${bound}.`), constraint).toEqual([`__value__(x,${value})`]);
        }
    });

    it('is exact with decimals', async () => {
        const one = async (constraint: string) => (await models(`c(1.5). ${constraint} #show.`)).join('|');
        for (const constraint of ['&sum{ x } = 3.5.', '&sum{ 2*x } = 7.', '&sum{ 0.1*x; 0.2*x } = 1.05.', '&sum{ x - 1.5 } = 2.', '&sum{ C*x } = 5.25 :- c(C).', '&sum{ "1.5"*x } = "5.25".', '&dom{ 3.5..3.5 } = x.', '&diff{ x - 0 } = 3.5.', '&sum{ x; -1.5 } = 2.', '&sum{ x/1.5 } = 7/3.']) {
            expect(await one(constraint), constraint).toBe('__value__(x,"7/2",3.5)');
        }
        expect(await one('&sum{ x(1.5); 1 } = 3.')).toBe('__value__(x(1.5),"2",2)');
        expect(await one('&sum{ -1.5*x } = 3.')).toBe('__value__(x,"-2",-2)');
    });

    it('solves what the assistants and the documentation say', async () => {
        const [not_negative, proteins] = HOW_TO_USE_TEMPLATES.split('__theory__(lpx)')[1].match(/`&sum\{[^`]*`/g)!.map(code => code.slice(1, -1));
        expect(await models(`food(oats,0.12). food(soy,0.36). ${not_negative} ${proteins} &sum{ kilos(F) : food(F,P) } = 1. #show.`))
            .toEqual(['__value__(kilos(oats),"2/3",0.6666666667) __value__(kilos(soy),"1/3",0.3333333333)']);
    });

    it('reads the exact values in other constraints', async () => {
        const [first] = await models('&sum{ 3*x } = -2.');
        expect(await models(`${first}. &sum{ y } = V :- __value__(x,V,_).`)).toEqual(['__value__(x,"-2/3",-0.6666666667) __value__(y,"-2/3",-0.6666666667)']);
        expect(await models('c("1/3"). &sum{ C*x; "1/2" } = "3/2" :- c(C). #show.')).toEqual(['__value__(x,"3",3)']);
        expect(await error('&sum{ x } = "1/0".')).toContain('division by zero');
    });

    it('needs no options for <, != and constraints in bodies', async () => {
        expect(await models('&sum{ x } > 1.')).toEqual(['__value__(x,"1+e",1)']);
        expect(await models('&int{ x }. &sum{ x } > 1. &sum{ x } < 3.')).toEqual(['__value__(x,"2",2)']);
        expect(await models('&dom{ 0..5 } = x. late :- &sum{ x } >= 2.')).toEqual(['__value__(x,"0",0)', '__value__(x,"2",2) late']);
        expect(await models('&sum{ x } = 1. &sum{ y } = 1. &sum{ x; -y } != 0.')).toEqual([]);
        expect(await models('&sum{ x } = 1. a :- &sum{ x } != 1. b :- &sum{ x } = 1.')).toEqual(['__value__(x,"1",1) b']);
        expect(await models('&dom{ 2..3; 7..9 } = x. &sum{ x } >= 4.')).toEqual(['__value__(x,"7",7)']);
        expect(warnings.filter(warning => /strict|rewrite/.test(warning))).toEqual([]);
    });

    it('is asked for by &int, or by its name', async () => {
        expect((await calls.search_models('&int{ x }. &sum{ 2*x } = 4.', 0, false))).toEqual([['__value__(x,"2",2)']]);
        expect(((await run('&sum{ 2*x } = 4.')) as { Error: string }).Error).toContain('Cannot load clingcon');
    });

    it('gives only the values of the variables that are shown', async () => {
        const program = 't(1..2). &sum{ s(T) } = T :- t(T). &sum{ x } = 4. ';
        expect(await models(`${program} &show{ x; s/1 }. #show.`)).toEqual(['__value__(s(1),"1",1) __value__(s(2),"2",2) __value__(x,"4",4)']);
        expect(await models(`${program} &show{ s(T) : t(T), T > 1 }. #show.`)).toEqual(['__value__(s(2),"2",2)']);
        expect(await models(`${program} &show{ }. #show.`)).toEqual(['']);
        expect(await error('{a}. &sum{ x } = 1. &show{ x : a }.')).toContain('have to be facts');
    });

    it('finds the best values of each model, or the best models', async () => {
        const program = '{a; b}. &sum{ x } >= 0. &sum{ 3*x } <= 1. &sum{ y } <= 4 :- a. &sum{ y } <= 7 :- not a. &sum{ y } >= 0. &maximize{ y; x }. #show a/0. #show b/0. &show{ y }. ';
        expect(await models(program)).toEqual(['__value__(y,"4",4) a', '__value__(y,"4",4) a b', '__value__(y,"7",7)', '__value__(y,"7",7) b']);
        expect(await optimal(program)).toEqual(['__value__(y,"7",7) b cost((-7.3333333333,))', '__value__(y,"7",7) cost((-7.3333333333,))']);
        expect(await optimal(program, 1)).toHaveLength(1);
        expect((await calls.brave_consequences(LPX + program)).sort()).toEqual(['b']);
        expect(await calls.cautious_consequences(LPX + program)).toEqual([]);
        expect(await calls.cautious_consequences(`${LPX}${program} :- not a. :- not b.`)).toEqual(expect.arrayContaining(['a', 'b']));
        expect(await optimal('&sum{ x } >= 2.5. &minimize{ 2*x }.')).toEqual(['__value__(x,"5/2",2.5) cost((5,))']);
        await expect(calls.search_optimal_models(`${LPX}&sum{ x } >= 1. &sum{ x } <= 0. &minimize{ x }.`, 1, true)).rejects.toThrow('found 0');
        // constant objectives are not objectives
        expect(await optimal('{a}. &sum{ x } = 1. &minimize{ x - x }.')).toHaveLength(2);
    });

    it('works in incremental programs', async () => {
        const steps = '#include <incmode>. #program base. &sum{ x(0) } = 0. #program step(t). &sum{ x(t); -x(t-1) } <= 2.5. &sum{ x(t); -x(t-1) } >= 0. #program check(t). &sum{ x(t) } >= 5 :- query(t). ';
        expect(await models(`${steps} #show.`)).toEqual(['__value__(x(0),"0",0) __value__(x(1),"5/2",2.5) __value__(x(2),"5",5)']);
        const best = (steps: number) => `#include <incmode>. &sum{ x } <= 2.5. &sum{ x } >= 0. &maximize{ x }. #program check(t). :- query(t), t < ${steps}. #show.`;
        expect(await optimal(best(0))).toEqual(['__value__(x,"5/2",2.5) cost((-2.5,))']);
        expect(await optimal(best(2), 1)).toEqual(['__value__(x,"5/2",2.5) cost((-2.5,))']);
        await expect(optimal(best(2))).rejects.toThrow('ask for 1 model');
    });

    it('says when there is no best value', async () => {
        expect(await error('&sum{ x } >= 0. &maximize{ x }.', 1, BEST)).toContain('the objective has no best value');
        expect(await error('{a}. &sum{ x } >= 0. &sum{ x } <= 3 :- a. &maximize{ x }.', 0, BEST)).toContain('the objective has no best value');
        expect(await error('&sum{ x } < 1. &maximize{ x }.', 1, BEST)).toContain('as close as you want to a limit');
        expect(await optimal('&int{ x }. &sum{ x } < 1. &maximize{ x }.')).toEqual(['__value__(x,"0",0) cost((0,))']);
        warnings = [];
        expect(await models('&sum{ x } >= 0. &maximize{ x }.')).toHaveLength(1);
        expect(warnings.join()).toContain('no best value in some models');
    });

    it.each([
        ['{a}. &sum{ x } >= 1. &minimize{ x }. :~ a. [1]', 'cannot be used together with #minimize'],
        ['&sum{ x*y } <= 1.', 'nonlinear'],
        ['&minimize{ x@2 }.', 'cannot parse operator'],
        ['&sum{ x } <= 1/0.', 'division by zero'],
        ['&dom{ 0..1 } = 1.5.', 'variable expected'],
        ['&sum{ x } <= ', 'error'],
    ])('refuses %s', async (program, message) => {
        expect(await error(program)).toContain(message);
        expect(await error(program, 1, BEST)).toContain(message);
        expect(await models('&sum{ x } = 1.')).toEqual(['__value__(x,"1",1)']);
    });

    it('accepts the options of clingo-lpx', async () => {
        const program = (options: string) => calls.search_models(`__theory__(lpx${options}). &sum{ 2*x } >= 1. &sum{ x } <= 2.`, 0, false);
        expect(await program('')).toEqual([['__value__(x,"1/2",0.5)']]);
        expect(await program(', "--integer-variables"')).toEqual([['__value__(x,"1",1)']]);
        expect((await program(', "--integer-variables", "--enumerate-integers"')).flat().sort()).toEqual(['__value__(x,"1",1)', '__value__(x,"2",2)']);
        await expect(program(', "--nothing"')).rejects.toThrow('clingo-lpx does not accept the option --nothing');
    });

    it('finds the same best models as trying all the points', async () => {
        let seed = 11;
        const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
        for (let i = 0; i < 80; i++) {
            // x and y in a polygon that depends on a(1) and a(2): the best value is where two lines cross; halves, thirds... are exact in units of 1/D
            const integer = i % 2 === 0;
            const line = () => ({ co: [random(7) - 3, random(7) - 3], bound: random(25) - 4, when: random(4) });
            const lines = Array.from({ length: 4 }, line);
            const [cx, cy, ca] = [random(9) - 4, random(9) - 4, random(5) - 2];
            const WHEN = ['', ' :- a(1)', ' :- a(2)', ' :- not a(1)'];
            const program = `{a(1..2)}. ${integer ? '&int{ x; y }. ' : ''}&dom{ 0..6 } = x. &dom{ 0..6 } = y. ` +
                lines.map(({ co, bound, when }) => `&sum{ ${co[0]}*x; ${co[1]}*y } <= ${bound}${WHEN[when]}.`).join(' ') + ` &dom{ 0..1 } = z. &sum{ z } = 1 :- a(2). &sum{ z } = 0 :- not a(2). &minimize{ ${cx}*x; ${cy}*y; ${ca}*z }. &show{ }.`;
            const best = [0, 1, 2, 3].flatMap(set => {
                const [a1, a2] = [set & 1, set >> 1];
                const holds = lines.filter(({ when }) => [true, a1, a2, !a1][when]).concat([{ co: [1, 0], bound: 6, when: 0 }, { co: [-1, 0], bound: 0, when: 0 }, { co: [0, 1], bound: 6, when: 0 }, { co: [0, -1], bound: 0, when: 0 }]);
                // [x, y, divisor]: integer points, or the crossings of the lines
                const points: number[][] = integer ? Array.from({ length: 49 }, (_, k) => [k % 7, k / 7 | 0, 1]) : holds.flatMap((p, j) => holds.slice(j + 1).flatMap(q => {
                    const det = p.co[0] * q.co[1] - p.co[1] * q.co[0];
                    const sign = Math.sign(det);
                    return det === 0 ? [] : [[sign * (p.bound * q.co[1] - p.co[1] * q.bound), sign * (p.co[0] * q.bound - p.bound * q.co[0]), sign * det]];
                }));
                const costs = points.filter(([x, y, d]) => holds.every(({ co, bound }) => co[0] * x + co[1] * y <= bound * d)).map(([x, y, d]) => [cx * x + cy * y + (a2 ? ca * d : 0), d]);
                return costs.length === 0 ? [] : [{ atoms: [...(a1 ? ['a(1)'] : []), ...(a2 ? ['a(2)'] : [])], cost: costs.reduce((p, q) => p[0] * q[1] <= q[0] * p[1] ? p : q) }];
            });
            const least = best.reduce<number[] | undefined>((p, { cost }) => p && p[0] * cost[1] <= cost[0] * p[1] ? p : cost, undefined);
            const expected = best.filter(({ cost }) => cost[0] * least![1] === least![0] * cost[1]).map(({ atoms }) => atoms.join(' ')).sort();
            if (cx === 0 && cy === 0 && ca === 0) continue;
            const found = await calls.search_optimal_models(LPX + program, 0, false, 'cost');
            expect({ program, found: sorted(found.map(atoms => atoms.filter(atom => !atom.startsWith('cost')))) }).toEqual({ program, found: expected });
            for (const atoms of found) {
                const cost = Number(/cost\(\((.*),\)\)/.exec(atoms.find(atom => atom.startsWith('cost'))!)![1]);
                expect(cost, program).toBeCloseTo(least![0] / least![1], 8);
            }
            expect(expected, program).toEqual(expected.length ? expect.arrayContaining(sorted((await calls.search_optimal_models(LPX + program, 1, false)).map(atoms => atoms.filter(atom => atom.startsWith('a('))))) : []);
        }
    }, 60000);
});

it('takes only numbers as costs, that are in the options of the next run', () => {
    for (const text of ['1 --stats=2', '1\t--stats=2', '1\n--stats', '--stats', '', ' ']) {
        const atoms = [`__lpx_cost("${text}",1,1)`, `__csp_cost("${text}")`];
        expect(take_exact_cost(atoms), text).toBeUndefined();
        expect(take_cost(atoms), text).toBeUndefined();
        expect(atoms).toHaveLength(2);
    }
    expect(take_exact_cost(['a', '__lpx_cost("-3/2+-1*e",-1.5,1)'])).toEqual({ exact: '-3/2+-1*e', cost: '-1.5', is_bounded: true });
    expect(take_cost(['__csp_cost("5@2 -3@0")'])).toEqual([5, -3]);
    expect(take_cost(['__csp_cost("2.50")'])).toEqual(['2.50']);
});
