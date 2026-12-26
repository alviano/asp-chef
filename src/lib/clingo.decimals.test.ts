// @vitest-environment node
// The decimals of our clingo (clingo6/decimals.patch), on both engines: examples, and random programs against the same
// computation with BigInt and brute force. clingo6/test.sh has longer checks, for who changes the patch.
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from './clingo6/clingo.js';
import clingo64 from './clingo6/clingo64.js';
import { init, type ClingoError, type ClingoResult, type RunFunction } from '$lib/clingo.module';

/** An exact number: `digits` without the point, that is before the last `scale` of them. */
interface Num { digits: bigint, scale: number, decimal: boolean }

const pow10 = (n: number) => 10n ** BigInt(n);
const abs = (n: bigint) => n < 0n ? -n : n;

function parse(text: string): Num {
    const [integer, fraction] = text.split('.');
    return { digits: BigInt(integer + (fraction ?? '')), scale: fraction?.length ?? 0, decimal: fraction !== undefined };
}

/** As clingo writes it: no zeros at the end, but for one digit after the point. */
function show({ digits, scale, decimal }: Num): string {
    if (!decimal) {
        return String(digits);
    }
    const text = String(abs(digits)).padStart(scale + 1, '0');
    const fraction = text.slice(text.length - scale).replace(/0+$/, '');
    return `${digits < 0n ? '-' : ''}${text.slice(0, text.length - scale)}.${fraction || '0'}`;
}

function round_div(a: bigint, b: bigint): bigint {     // half away from zero
    const res = (2n * abs(a) + abs(b)) / (2n * abs(b));
    return (a < 0n) === (b < 0n) ? res : -res;
}

const at_scale = (x: Num, scale: number) => x.digits * pow10(scale - x.scale);

function add(a: Num, b: Num, sign = 1n): Num {
    const scale = Math.max(a.scale, b.scale);
    return { digits: at_scale(a, scale) + sign * at_scale(b, scale), scale, decimal: a.decimal || b.decimal };
}

const mul = (a: Num, b: Num): Num => ({ digits: a.digits * b.digits, scale: a.scale + b.scale, decimal: a.decimal || b.decimal });

function div(a: Num, b: Num): Num {
    if (a.decimal || b.decimal) {
        return { digits: round_div(a.digits * pow10(10 + b.scale), b.digits * pow10(a.scale)), scale: 10, decimal: true };
    }
    const quotient = a.digits / b.digits;       // rounds toward zero, clingo 6 down
    return { digits: quotient - (a.digits % b.digits !== 0n && (a.digits < 0n) !== (b.digits < 0n) ? 1n : 0n), scale: 0, decimal: false };
}

const compare = (a: Num, b: Num) => Number(add(a, b, -1n).digits > 0n) - Number(add(a, b, -1n).digits < 0n);

/** The same numbers at every run (mulberry32). */
function random_numbers(seed: number) {
    const next = () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const int = (low: number, high: number) => low + Math.floor(next() * (high - low + 1));
    return { int, pick: <T>(values: T[]) => values[int(0, values.length - 1)] };
}

describe.each([['clingo', clingo], ['clingo with 64-bit addresses', clingo64]])('decimals in %s', (_name, factory) => {
    let run: RunFunction;
    beforeAll(async () => { run = await init(factory); });

    const error_of = async (program: string) => (await run(program) as ClingoError).Error;
    async function solve(program: string, models = 1, options: string[] = []) {
        const result = await run(program, models, options);
        expect((result as unknown as ClingoError).Error).toBeUndefined();
        return result as ClingoResult;
    }
    const atoms = async (program: string) => (await solve(program)).Call[0].Witnesses![0].Value!;

    it.each([
        ['1.50', '1.5'], ['1.0', '1.0'], ['-0.0', '0.0'], ['0.1+0.2', '0.3'], ['3.5+3.5', '7.0'], ['1-0.9', '0.1'], ['0.1*0.1', '0.01'],
        ['7/2', '3'], ['-7/2', '-4'], ['7.0/2', '3.5'], ['1/3.0', '0.3333333333'], ['-2/3.0', '-0.6666666667'], ['|-1.5|', '1.5'],
        ['@round(2.345,2)', '2.35'], ['@round(-2.5,0)', '-3.0'], ['@round(1.04,1)', '1.0'], ['@int(2.9)', '2'], ['@int(-2.9)', '-2'],
        ['12345678901234567890.5*2', '24691357802469135781.0'], ['0.000000000000000001+1', '1.000000000000000001'],
    ])('%s is %s', async (term, value) => expect(await atoms(`a(${term}).`)).toEqual([`a(${value})`]));

    it('1 and 1.0 are different terms with the same value', async () => {
        expect((await atoms('p(1;1.0;1.5). same(X) :- p(X), X = 1. less(X) :- p(X), X < 1.5. most(X) :- p(X), X <= 1. #show same/1. #show less/1. #show most/1.')).sort())
            .toEqual(['less(1)', 'less(1.0)', 'most(1)', 'most(1.0)', 'same(1)']);
    });

    it.each([
        ['1.0..1.3', '1.0 1.1 1.2 1.3'], ['0.00..0.02', '0.0 0.01 0.02'], ['-0.1..0.1', '-0.1 0.0 0.1'], ['1..1.2', '1.0 1.1 1.2'], ['0.0..2*0.1', '0.0 0.1 0.2'],
        ['1.0..0.5', ''],
    ])('the range %s', async (range, values) => {
        expect((await atoms(`a(X) :- X = ${range}.`)).map(atom => atom.slice(2, -1)).sort((a, b) => Number(a) - Number(b)).join(' ')).toBe(values);
    });

    it.each([
        ['#sum{1.5,a; 2.5,b; -1,c}', '3.0'], ['#sum+{1.5,a; -2.5,b}', '1.5'], ['#max{1; 1.5}', '1.5'], ['#min{1.5; 2}', '1.5'], ['#count{1.5; 1; 1.0}', '3'],
    ])('%s is %s', async (aggregate, value) => expect(await atoms(`a(X) :- X = ${aggregate}.`)).toEqual([`a(${value})`]));

    it('integers and decimals are not mixed by `=`', async () => {
        expect(await error_of('{a}. b :- #sum{1.5 : a} = 2.')).toContain('1:27-28: error: mixed integers and decimals');
        expect(await error_of('{a}. b :- #sum{1 : a} != 2.0.')).toContain('mixed integers and decimals');
        expect(await atoms('a. b :- #sum{1.5 : a} <= 2.')).toEqual(['a', 'b']);
    });

    it('optimizes with decimals, for each priority', async () => {
        const { Models, Result } = await solve('1 {a; b; c} 1. #minimize{1.25@2 : a; 0.75@2,b : b; 0.75@2,c : c}. #maximize{3@1 : b; 2@1 : c}.', 0);
        expect([Result, Models.Costs]).toEqual(['OPTIMUM FOUND', ['0.75', -3]]);
    });

    it('large weights are exact, and an error over the limit', async () => {
        const { Models } = await solve('{a}. #maximize{1000000000000.000001 : a}.', 0);
        expect(Models.Costs).toEqual(['-1000000000000.000001']);
        expect(await error_of('{a}. #maximize{2000000000000.000001 : a}.')).toContain('weight out of range');     // one weight: 2^60
        const five = (weight: string) => `{a(1..5)}. #maximize{${weight},X : a(X)}. b :- #sum{1000000000000000000,X : a(X)} > 1.`;
        expect(await error_of(five('1000000000000.000001'))).toContain('are too large: their sum has to be below 4.6e18');
        expect(await error_of(five('1'))).toContain('the weights of #sum are too large');
        expect(await atoms('{a}. :- not a. b :- #sum{4000000000,1 : a; 4000000000,2 : a} = 8000000000.')).toEqual(['a', 'b']);      // over 32 bits
    });

    it('nothing is remembered of a program with decimals', async () => {
        const program = '{a; b}. c :- #sum{2,a : a; 3,b : b} >= 3. #minimize{2 : a; 3 : b}. :- not c.';
        const { Models, Call } = await solve(program, 0);
        await solve('{a}. #minimize{0.125 : a}.', 0);
        await error_of('a(2.0**2).');
        const again = await solve(program, 0);
        expect([again.Models.Costs, again.Call[0].Witnesses!.at(-1)!.Value]).toEqual([Models.Costs, Call[0].Witnesses!.at(-1)!.Value]);
        expect(Models.Costs).toEqual([3]);
    });

    it('random numbers: the same results as with BigInt', async () => {
        const { int, pick } = random_numbers(1);
        const number = () => {
            const digits = (n: number) => Array.from({ length: n }, () => int(0, 9)).join('');
            const text = `${pick(['', '', '-'])}${int(1, 9)}${digits(pick([0, 1, 3, 8, 15]))}`;
            return pick([true, true, true, false]) ? `${text}.${digits(pick([1, 2, 5, 9]))}` : text;
        };
        const facts: string[] = [], expected: string[] = [];
        for (let i = 0; i < 500; i++) {
            const [x, y] = [number(), number()], [a, b] = [parse(x), parse(y)];
            facts.push(`n(${i},${x},${y}).`);
            const results = [add(a, b), add(a, b, -1n), mul(a, b), div(a, b)].map(show).join();
            // computed while parsing, and then with variables
            facts.push(`c(${i},${x}+(${y}),${x}-(${y}),${x}*(${y}),${x}/(${y})).`);
            expected.push(`c(${i},${results})`, `v(${i},${results})`, `${['less', 'same', 'more'][compare(a, b) + 1]}(${i})`);
        }
        const found = await atoms(`${facts.join('\n')} v(I,X+Y,X-Y,X*Y,X/Y) :- n(I,X,Y). less(I) :- n(I,X,Y), X < Y. more(I) :- n(I,X,Y), X > Y.
            same(I) :- n(I,X,Y), X <= Y, X >= Y. #show c/5. #show v/5. #show less/1. #show more/1. #show same/1.`);
        expect(found.sort()).toEqual(expected.sort());
    });

    it('random sums and costs: the same models as with brute force', async () => {
        const { int, pick } = random_numbers(2);
        const holds: Record<string, (order: number) => boolean> = {
            '<': o => o < 0, '<=': o => o <= 0, '>': o => o > 0, '>=': o => o >= 0, '=': o => o === 0, '!=': o => o !== 0,
        };
        for (let i = 0; i < 60; i++) {
            const scale = int(1, 3), size = int(3, 6), relation = pick(Object.keys(holds));
            const number = (): Num => ({ digits: BigInt(int(-3000, 6000)), scale, decimal: true });
            const weights = Array.from({ length: size }, number), costs = Array.from({ length: size }, number);
            const total = (values: Num[], set: number[]) => set.reduce((sum, j) => sum + values[j].digits, 0n);
            const sets = Array.from({ length: 2 ** size }, (_, bits) => weights.map((_, j) => j).filter(j => bits >> j & 1));
            const bound = total(weights, pick(sets));
            const good = sets.filter(set => holds[relation](Number(total(weights, set) - bound)));
            const program = `{s(0..${size - 1})}. ${weights.map((w, j) => `w(${j},${show(w)}). c(${j},${show(costs[j])}).`).join(' ')}
                :- not #sum{W,I : s(I), w(I,W)} ${relation} ${show({ digits: bound, scale, decimal: true })}. #show s/1.`;
            const names = (list: number[][]) => list.map(set => set.map(j => `s(${j})`).join(' ')).sort();
            const models = (result: ClingoResult) => (result.Call[0].Witnesses ?? []).map(({ Value }) => [...Value!].sort().join(' ')).sort();
            expect(models(await solve(program, 0)), program).toEqual(names(good));

            if (good.length > 0) {
                const best = good.map(set => total(costs, set)).reduce((a, b) => a < b ? a : b);
                for (const strategy of ['bb', 'usc,stratify']) {
                    const result = await solve(`${program} #minimize{C,I : s(I), c(I,C)}.`, 0, ['--opt-mode=optN', '--quiet=1', `--opt-strategy=${strategy}`]);
                    expect(result.Models.Costs!.map(String), program).toEqual([show({ digits: best, scale, decimal: true })]);
                    expect(models(result), program).toEqual(names(good.filter(set => total(costs, set) === best)));
                }
            }
        }
    });
});
