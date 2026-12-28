import {describe, expect, it} from 'vitest';
import {options_of, test_context} from '$lib/core/testing';
import {apply, declared_options, default_extra_options, with_defaults} from './Javascript.logic';

const LINES = ['A|number||10', 'B|bool||true', 'C|text||c'];
const DECLARED = [
    {name: 'A', type: 'number', placeholder: '', default: '10'},
    {name: 'B', type: 'bool', placeholder: '', default: true},
    {name: 'C', type: 'text', placeholder: '', default: 'c'},
];

describe('the options of Javascript', () => {
    it('are declared in lines; other things are ignored', () => {
        expect(declared_options(LINES)).toEqual(DECLARED);
        expect(declared_options({name: 'N', options: LINES})).toEqual(DECLARED);
        expect(declared_options([[{str: 'a'}]])).toEqual([]);
        expect(declared_options({name: 'N'})).toEqual([]);
    });

    it('have the default values, unless the recipe has its own', () => {
        expect(with_defaults({A: '', B: 'false', old: 'x'}, DECLARED)).toEqual({A: '', B: false, C: 'c', old: 'x'});
    });

    it.each([['asked here', undefined, 2], ['given by the page', DECLARED, 1]])('are given to the code: %s', async (_, shown, runs) => {
        const calls: unknown[] = [];
        const context = test_context({
            show: async () => shown,
            run_javascript: async (_code, _input, options) => { calls.push(options); return options === 'DESCRIBE' ? LINES as any : []; },
        });
        await apply([], options_of(default_extra_options, {code: 'DESCRIBE', options: {C: 'mine'}}), context);
        expect(calls.length).toBe(runs);
        expect(calls.at(-1)).toEqual({A: '10', B: true, C: 'mine'});
    });
});
