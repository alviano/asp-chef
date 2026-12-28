// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from './clingo6/clingo.js';
import clingo64 from './clingo6/clingo64.js';
import clingo_dl from './clingo6/clingo-dl.js';
import clingo_dl64 from './clingo6/clingo-dl64.js';
import { type ClingoResult, init, type RunFunction } from '$lib/clingo.module';
import { ClingoCalls } from '$lib/core/clingo';
import { to_clingo_6 } from '$lib/core/clingo6';
import { to_clingo_5 } from '$lib/core/templates';
import { needs_clingo_dl } from '$lib/core/theories';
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
        run = await init(factory, { clingo_dl: async () => { loaded++; return { factory: with_dl }; } });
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
        ['__theory__(dl, "--minimize-variable=x"). &diff{ 0 - x } <= 0.', 'is not supported in ASP Chef'],
        ['__theory__(dl, "--foo"). a.', 'does not accept the option --foo'],
        ['a.\nb :- &diff{ x - 0 <= 3.', '<string>:2:'],
        ['&diff{ x - 0 } <= 1. &sum{ x } <= 3.', 'atom definition not found `sum/0`'],
    ])('refuses %s', async (program, message) => {
        expect(await error(program)).toContain(message);
        expect(await values('&diff{ 0 - x } <= -3.')).toBe('x,3');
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
        const other = await init(factory, { clingo_dl: async () => {
            if (fails) throw new Error('offline');
            return { factory: with_dl };
        } });
        expect(await other('&diff{ 0 - x } <= -3.')).toMatchObject({ Result: 'ERROR', Error: expect.stringContaining('Cannot load clingo-dl') });
        fails = false;
        expect((await other('&diff{ 0 - x } <= -3.') as ClingoResult).Call[0].Witnesses![0].Value).toEqual(['__value__(x,3)']);
    });
});

it('reads programs with a very long string', () => {
    const text = `p("${'a\\"'.repeat(5_000_000)}${'b'.repeat(20_000_000)}").`;
    expect(needs_clingo_dl(`${text} &diff{ 0 - x } <= -3.`)).toBe(true);
    expect(needs_clingo_dl(`${text} % &diff{ 0 - x } <= -3.`)).toBe(false);
    expect(to_clingo_6(`${text} a :- not b(_).`)).toBe(`${text} a :- not b(*).`);
    expect(to_clingo_5(text)).toBe(text);
}, 30000);

it('knows which programs need clingo-dl', () => {
    for (const program of ['&diff{ x - y } <= 1.', 'a :- not &diff { x - y } <= 1.', ':- & diff\n{ x-y } > 1.', '__theory__(dl).', 'a. __theory__( dl, "--rdl" ).']) {
        expect(needs_clingo_dl(program), program).toBe(true);
    }
    for (const program of ['a.', '% &diff{ x - y } <= 1.', '%* &diff{ x } *% a.', 'a("&diff{ x }").', '__theory__(clingcon). &sum{ x } <= 1.', '&different{ x } <= 1.',
        '#theory t { term { - : 1, binary, left }; &diff/0 : term, {<=}, term, any }. &diff{ x - y } <= 1.', 'x__theory__(dl).']) {
        expect(needs_clingo_dl(program), program).toBe(false);
    }
    expect(needs_clingo_dl('__apply_template__("t").', '__template__("t").\n__theory__(dl).\n__end__.')).toBe(true);
});
