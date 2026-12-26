// @vitest-environment node
// Parse CSV and Generate CSV with the real clingo: numbers keep all their digits, in both directions.
import { beforeAll, describe, expect, it } from 'vitest';
import { Base64 } from 'js-base64';
import { get_defaults } from '$lib/core/operation';
import { type LoadedOperations, load_operations, node_clingo_run, type NodeClingoRun, run_recipe_in_node } from '$lib/node/runner';
import { text2number } from '$lib/core/decimals';

let loaded: LoadedOperations;
let clingo_run: NodeClingoRun;

beforeAll(async () => {
    [loaded, clingo_run] = await Promise.all([load_operations(), node_clingo_run()]);
}, 60000);

async function run(...recipe: [string, Record<string, unknown>][]) {
    const {output, errors} = await run_recipe_in_node({
        recipe: recipe.map(([operation, options], index) => ({id: `${index}`, operation, options: {
            stop: false, apply: true, show: true, readonly: false, hide_header: false,
            ...get_defaults(loaded.operations.get(operation)!.default_extra_options), ...options,
        }})), input: '', encode_input: false, decode_output: false,
    }, {clingo_run, operations: loaded.operations});
    expect(errors).toEqual([]);
    return output[0].map(atom => atom.str);
}

const facts = (rules: string): [string, Record<string, unknown>] => ['Search Models', {rules}];
const csv = (text: string) => facts(`__base64__("${Base64.encode(text)}").`);
const decoded = (atoms: string[]) => atoms.map(atom => Base64.decode(atom.slice('__base64__("'.length, -2)));

describe('Numbers of Parse CSV', () => {
    it.each([
        ['7', '7'], ['007', '7'], ['+5', '5'], ['5.', '5'], ['-3', '-3'], [' 7 ', '7'], ['0', '0'], ['-0', '0'],
        ['1.5', '1.5'], ['1.50', '1.5'], ['.5', '0.5'], ['-.25', '-0.25'], ['341.0', '341.0'], ['0.00', '0.0'], ['-0.0', '0.0'],
        ['50%', '0.5'], ['12.5%', '0.125'], ['100%', '1.0'], ['1%', '0.01'],
        ['1e3', '1000'], ['1E+3', '1000'], ['1e-3', '0.001'], ['1.5e-7', '0.00000015'], ['1.25e1', '12.5'], ['1.5e3', '1500.0'],
        ['0.1234567890123456789', '0.1234567890123456789'], ['12345678901234567890', '12345678901234567890'],
        ['0.' + '0'.repeat(29) + '15', '0.' + '0'.repeat(28) + '02'], ['1e-40', '0.0'], ['10e-1', '1.0'],
        ['', undefined], ['.', undefined], ['-', undefined], ['%', undefined], ['e5', undefined], ['1,234', undefined],
        ['2024-01-02', undefined], ['$5', undefined], ['(5)', undefined], ['1.2.3', undefined], ['1e9999', undefined],
    ])('%j is %j', (text, number) => expect(text2number(text)).toBe(number));
});

describe('CSV', () => {
    it('is parsed to decimals that clingo compares and sums', async () => {
        const atoms = await run(csv('21.5;100.25;7;50%'), ['Parse CSV', {separator: ';'}],
            facts('big(V) :- __cell__(_,_,V), V > 25. sum(S) :- S = #sum{V,C : __cell__(_,C,V)}. #show big/1. #show sum/1.'));
        expect(atoms.sort()).toEqual(['big(100.25)', 'sum(129.25)']);
    });

    it('has the strings that look like numbers only to xlsx', async () => {
        expect(await run(csv('$5;1,234;2024-01-02;"1.50"'), ['Parse CSV', {separator: ';', output_predicate: 'c'}]))
            .toEqual(['c(1,1,"$5")', 'c(1,2,"1,234")', 'c(1,3,"2024-01-02")', 'c(1,4,1.5)']);
    });

    it.each([
        ['1.5', '1.5'], ['2.0', '2.0'], ['-0.25', '-0.25'], ['0', '0'], ['0.0', '0.0'], ['0.1234567890123456789', '0.1234567890123456789'],
        ['1234567890123456789012.5', '1234567890123456789012.5'], ['123456789012', '123456789012'],
        ['real("1.5")', '1.5'], ['"1.50"', '1.50'], ['""', ''], ['"a b"', 'a b'], ['"a,b"', '"a,b"'], ['f(1.5)', 'f(1.5)'], ['real(1,2)', '"real(1,2)"'],
    ])('is generated from %s as %s', async (term, text) => {
        expect(decoded(await run(facts(`__cell__(1,1,${term}). __cell__(1,2,7).`), ['Generate CSV', {separator: 'COMMA'}])))
            .toEqual([`${text},7`]);
    });

    it('is the same after Parse CSV and Generate CSV', async () => {
        const text = 'a,b,c\n1.5,341.0,-7\n0.1234567890123456789,12345678901234567890,x y';
        expect(decoded(await run(csv(text), ['Parse CSV', {separator: 'COMMA'}], ['Generate CSV', {separator: 'COMMA'}]))).toEqual([text]);
    });
});
