import {readdirSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {OTHER_WORDS, find_operations, related_operations, typos} from './related_operations';

// without spaces, as the names of the files
const NAMES = readdirSync('src/lib/operations', {recursive: true}).map(String)
    .filter(file => file.endsWith('.logic.ts')).map(file => file.replace('.logic.ts', '').replaceAll('\\', '/'));
const SOME = ['Chart.js', 'Graph', 'Optimize', 'Output', 'Parse CSV', 'Search Models', 'Select Model', 'Vega'];

describe('related operations', () => {
    it('proposes only operations that exist', () => {
        const names = Object.values(OTHER_WORDS).flat();
        expect(names.map(name => name.replaceAll(' ', '')).filter(name => !NAMES.includes(name))).toEqual([]);
    });

    it('knows other words for them', () => {
        expect(related_operations(SOME, 'plot')).toEqual(['Chart.js', 'Vega']);
        expect(related_operations(SOME, 'Minimize')[0]).toBe('Optimize');
        expect(related_operations(SOME, 'solve')[0]).toBe('Search Models');
    });

    it.each([['serch', 'Search Models'], ['seacrh', 'Search Models'], ['optmize', 'Optimize'], ['serch modls', 'Search Models'], ['garph', 'Graph']])(
        'finds %s, mistyped', (text, name) => {
            expect(related_operations(SOME, text)[0]).toBe(name);
        });

    it('does not guess from too little, or from regular expressions', () => {
        for (const text of ['', 'xq', 'zzzzzz', '^Grahp$', '(', 'TEST-3faf3fb6-5c02-451a-be19-2a55708d5194']) {
            expect(related_operations(SOME, text), text).toEqual([]);
        }
    });

    it('is used only if no name has the text', () => {
        expect(find_operations(SOME, 'chart')).toEqual({operations: ['Chart.js'], related: false});
        expect(find_operations(SOME, 'plot')).toEqual({operations: ['Chart.js', 'Vega'], related: true});
        expect(find_operations(SOME, 'zzzzzz')).toEqual({operations: [], related: true});
    });

    it('counts typos', () => {
        expect([typos('graph', 'graph'), typos('garph', 'graph'), typos('grap', 'graph'), typos('', 'ab')]).toEqual([0, 1, 1, 2]);
    });
});
