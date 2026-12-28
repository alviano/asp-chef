// @vitest-environment node
// Programs that are solved step by step, up to the first step with a model.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from './clingo6/clingo.js';
import clingo64 from './clingo6/clingo64.js';
import clingo_dl from './clingo6/clingo-dl.js';
import clingo_dl64 from './clingo6/clingo-dl64.js';
import { init, type RunFunction } from '$lib/clingo.module';
import { ClingoCalls } from '$lib/core/clingo';
import { incremental } from '$lib/core/incremental';
import type { TemplateLibrary } from '$lib/core/templates';

const library: TemplateLibrary = JSON.parse(readFileSync('src/lib/clingo6/templates.json', 'utf8'));
const WALK = `#program base. at(0,0).
#program step(t). { at(X+1,t) } :- at(X,t-1).
#program check(t). :- query(t), not at(3,t).
#show at/2. `;
const INCMODE = '#include <incmode>. ';
const PLAN = ['at(0,0)', 'at(1,1)', 'at(2,2)', 'at(3,3)'];

describe.each([['clingo', clingo, clingo_dl], ['clingo with 64-bit addresses', clingo64, clingo_dl64]])('incremental programs in %s', (_name, factory, with_dl) => {
    let run: RunFunction;
    let calls: ClingoCalls;

    beforeAll(async () => {
        run = await init(factory, { templates: async () => library, theories: { dl: async () => ({ factory: with_dl }) } });
        calls = new ClingoCalls(run);
    });
    const models = async (program: string, number = 0) => (await calls.search_models(program, number, false)).map(atoms => [...atoms].sort());

    it('gives the models of the first step that has some', async () => {
        for (const program of [INCMODE + WALK, WALK + INCMODE, WALK]) {
            expect(await models(program)).toEqual([PLAN]);
        }
        expect((await calls.search_model(WALK)).sort()).toEqual(PLAN);
        expect(await models(`${WALK} #program base. {a}. #show a/0.`)).toHaveLength(2);
        expect(await models(`${WALK} #program base. {a}. #show a/0.`, 1)).toHaveLength(1);
        await expect(calls.search_models(WALK, 2, true)).rejects.toThrow('Expecting 2 models, found 1');
    });

    it('finds the best models and the consequences at that step', async () => {
        const program = `${WALK} #program base. {a; b; c}. :- not a, not b. #minimize{ 2,a : a; 2,b : b; 1,c : c }. #show a/0. #show b/0. #show c/0. `;
        const best = (await calls.search_optimal_models(program, 0, false, 'cost')).map(atoms => atoms.sort().join(' ')).sort();
        expect(best).toEqual(['a', 'b'].map(x => [x, ...PLAN, 'cost((2,))'].sort().join(' ')).sort());
        expect((await calls.cautious_consequences(program)).sort()).toEqual(PLAN);
        expect((await calls.brave_consequences(program)).sort()).toEqual(['a', ...PLAN, 'b'].sort());
        // with the cost of the steps
        expect(await calls.search_optimal_models(`${WALK} #program step(t). {wait(t)}. #minimize{ 1,t : wait(t) }.`, 1, true, 'cost')).toHaveLength(1);
    });

    it('has a limit for the steps, as clingo 5', async () => {
        expect(await models(`${WALK} #const imax = 4.`)).toEqual([PLAN]);
        expect(await models(`${WALK} #const imax = 3.`)).toEqual([]);
        await expect(calls.cautious_consequences(`${WALK} #const imax=3.`)).rejects.toThrow('NO MODEL');
        await expect(calls.search_optimal_models(`${WALK} #const imax=3. #minimize{ 1 }.`, 1, true)).rejects.toThrow('found 0');
        // at least 3 steps, 0, 1 and 2: the models are of the last one
        const free = `${WALK.replace(':- query(t), not at(3,t).', '')} #const imin = 3.`;
        expect(await models(free)).toEqual(expect.arrayContaining([['at(0,0)'], ['at(0,0)', 'at(1,1)'], ['at(0,0)', 'at(1,1)', 'at(2,2)']]));
        expect(await models(free)).toHaveLength(3);
        expect(await calls.search_optimal_models(`${free} #program step(t). #minimize{ 1,t : not at(t,t) }.`, 0, false, 'cost')).toHaveLength(1);
    });

    it('solves the templates of dumbo-asp step by step', async () => {
        let checked = 0;
        for (const [name, { example }] of Object.entries(library.templates)) {
            const horizon = /__expect_horizon__\((\d+)\)/.exec(example)?.[1];
            if (!horizon) continue;
            const found = await models(example, 0);
            expect(found.length, name).toBeGreaterThan(0);
            for (const atoms of found) {
                expect(atoms.filter(atom => atom.startsWith('query(')), name).toEqual([`query(${horizon})`]);
            }
            const expected = [...example.matchAll(/__expect_model__\((.*)\)\.$/gm)].map(([, atoms]) => atoms.split(/, (?=\w+\()/).sort());
            const names = new Set(/__project__\((.*)\)/.exec(example)?.[1].split(', '));
            const projected = new Set(found.map(atoms => JSON.stringify(atoms.filter(atom => names.has(atom.split('(')[0])))));
            for (const atoms of expected) expect([...projected], name).toContain(JSON.stringify(atoms));
            const number = /__expect_models__\((\d+)\)/.exec(example)?.[1];
            if (number) expect(found.length, name).toBe(Number(number));
            checked++;
        }
        expect(checked).toBeGreaterThanOrEqual(5);
    });

    it('works with the constraints of a theory', async () => {
        const program = '#program base. &diff{ 0 - x } <= 0. #program step(t). go(t). #program check(t). &diff{ 0 - x } <= -5 :- query(t). &diff{ x - 0 } <= 2*t :- query(t). #show.';
        expect(await models(program)).toEqual([['__value__(x,5)']]);
    });

    it('does not change the other programs', async () => {
        expect(await models('#program step(t). a(t). #program base. b.')).toEqual([['b']]);
        expect(await models('b. % #program step(t). #program check(t).')).toEqual([['b']]);
        const text = await run(`${WALK}`, 0, ['--convert=text']) as { atoms?: string[] };
        expect((text.atoms ?? []).join('\n')).not.toContain('at(1,1)');
    });
});

it('knows which programs are solved step by step', () => {
    expect(incremental('a.')).toBeUndefined();
    expect(incremental('#program step(t). a(t).')).toBeUndefined();
    expect(incremental('a("#program step(t). #program check(t).").')).toBeUndefined();
    expect(incremental('#include <incmode>. #const imax=7.')).toEqual({ include: '', options: ['--imax=7'] });
    expect(incremental('#program step(k). #program check(k). #const imin = 2. % #const imax = 3.')).toEqual({ include: '\n#include <incmode>.', options: ['--imin=2'] });
    expect(incremental('goal(a).', '#program step(t). #program check(t).')).toBeDefined();
});
