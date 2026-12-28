// @vitest-environment node
// Recipes run in Node: real logic modules, real clingo (no browser).
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Base64 } from 'js-base64';
import { get_defaults } from '$lib/core/operation';
import { compress, decode_recipe_hash, encode_recipe_json, type Ingredient, type RecipeData } from '$lib/core/recipe_format';
import type { Model } from '$lib/core/atoms';
import { format_decoded_models, format_models } from '$lib/core/pipeline';
import { apply as minizinc_apply } from '$lib/operations/MiniZinc.logic';
import { type LoadedOperations, load_operations, node_clingo_run, type NodeClingoRun, run_recipe_in_node } from '$lib/node/runner';

let loaded: LoadedOperations;
let clingo_run: NodeClingoRun;

// no model for a long time: 12 pigeons in 11 holes
const PIGEONHOLE = 'p(1..12). h(1..11). 1 { at(P,H) : h(H) } 1 :- p(P). :- at(P1,H), at(P2,H), P1 < P2.';

beforeAll(async () => {
    [loaded, clingo_run] = await Promise.all([load_operations(), node_clingo_run()]);
}, 60000);

function ingredient(operation: string, options: Record<string, unknown> = {}): Ingredient {
    const logic = loaded.operations.get(operation);
    if (logic === undefined) {
        throw new Error(`${operation}: ${loaded.unavailable.get(operation.replace(/ /g, ''))}`);
    }
    return {
        id: `${operation}-id`,
        operation,
        options: {stop: false, apply: true, show: true, readonly: false, hide_header: false,
            ...get_defaults(logic.default_extra_options), ...options},
    };
}

function run(recipe: Ingredient[], input = '', encode_input = false, clingo_timeout?: number, allow_javascript = false, allow_python = false) {
    const data: RecipeData = {recipe, input, encode_input, decode_output: false};
    return run_recipe_in_node(data, {clingo_run, operations: loaded.operations, clingo_timeout, allow_javascript, allow_python});
}

describe('Node runner', () => {
    it('loads the logic of the operations', () => {
        expect(loaded.operations.size).toBeGreaterThan(100);
        expect(loaded.operations.has('Search Models')).toBe(true);
    });

    it('runs clingo', async () => {
        const report = await run([ingredient('Search Models', {rules: '{b; c}.\n:- not b, not c.', number: 0, raises: false})], 'a.');
        expect(report.errors).toEqual([]);
        expect(format_models(report.output).split('\n§\n').sort()).toEqual(['a.\nb.', 'a.\nb.\nc.', 'a.\nc.']);
    });

    describe('errors tell where they are', () => {
        const encode = (content: string) => ingredient('Encode', {predicate: '__base64__', content});
        const search = (rules: string) => ingredient('Search Models', {rules, number: 1, raises: true});
        const first_error = async (recipe: Parameters<typeof run>[0], input = 'n(1).') => (await run(recipe, input)).errors[0];

        it('in a program encoded above', async () => {
            expect(await first_error([encode('a(1).\nb(X) :- a(X)\nc(1).'), search('d.')]))
                .toContain('#2. Search Models: #1. Encode, line 3, column 1:\n    c(1).\n');
        });

        it('in Lua', async () => {
            expect(await first_error([search('q.\n#script (lua)\nfunction f(x)\n  return nil + 1\nend\n#end.\np(@f(1)).')]))
                .toContain('Line 4, column 3:\n    return nil + 1\n');
        });

        it('in a query without the end', async () => {
            const error = await first_error([encode('# Title\n\nHello {{ #show X : n(X).'), ingredient('Expand Mustache Queries')]);
            expect(error).toContain('#1. Encode, line 3, column 7:');
            expect(error).toContain('this query is not closed');
        });

        it('in a query without models', async () => {
            expect(await first_error([encode('Hello {{ :- n(1). }}'), ingredient('Expand Mustache Queries')]))
                .toContain('Expecting 1 models, found 0, for the query {{ :- n(1). }}');
        });

        it('the last rule of Union and Intersection is not lost after a comment', async () => {
            for (const operation of ['Union', 'Intersection']) {
                const report = await run([encode('a. % comment'), ingredient(operation, {rules: 'b.'})], 'n(1).');
                expect(report.errors).toEqual([]);
                expect(report.output[0].map(atom => atom.str)).toContain('b');
            }
        });

        it('an atom without a text, and a wrong predicate', async () => {
            expect(await first_error([search('a.')], '__base64__(1).')).toContain('__base64__(1) has no encoded text');
            expect(await first_error([ingredient('Encode', {predicate: 'Foo', content: 'x'})])).toContain('"Foo" cannot be the name of a predicate');
        });
    });

    describe('warnings of clingo', () => {
        const warnings = async (rules: string, input = 'n(1). n(2).') => {
            const report = await run([ingredient('Search Models', {rules, number: 1, raises: true})], input);
            expect(report.errors).toEqual([]);
            return report.warnings;
        };

        it('are told once, with their place', async () => {
            expect(await warnings('a.\nb(X, @f(X)) :- n(X).', 'n(1).\n§\nn(2).')).toEqual([
                '#1. Search Models: Line 2, column 6:\n    b(X, @f(X)) :- n(X).\n         ^^^^^\ninfo: function not found `@f/1`\n' +
                'Hint: functions are defined in `#script (lua)`, here or in an ingredient above, such as Lua @-terms.']);
            const [warning] = await warnings('b(X + c) :- n(X).');
            expect(warning).toContain('info: operation undefined: X+c');
        });

        it('are not for predicates that are missing', async () => {
            expect(await warnings('a :- missing(X), not other.')).toEqual([]);
        });

        it('are also those of queries', async () => {
            const report = await run([ingredient('Encode', {predicate: '__base64__', content: 'Hello {{ #show X + c : n(X). }}'}),
                ingredient('Expand Mustache Queries')], 'n(1).');
            expect(report.warnings).toHaveLength(1);
            expect(report.warnings[0]).toContain('operation undefined');
        });
    });

    it('decimals go through the ingredients', async () => {
        const report = await run([
            ingredient('Search Models', {rules: 'grid(X) :- X = 0.0..0.3. half(N/2.0) :- n(N). lua(@double(0.25)).\n' +
                '#script (lua) function double(x) return x.number * 2 end #end.', number: 1, raises: true}),
            ingredient('Search Models', {rules: 'ok :- half(3.5), grid(X), X = 0.1+0.2, lua(0.5). same :- half(3.5), n(3.5).', number: 1, raises: true}),
            ingredient('Optimize', {rules: '1 {take(X) : grid(X)} 1. #maximize{X*10 : take(X)}. #minimize{2.5@2}.', number: 1, raises: true}),
        ], 'n(7).');
        expect(report.errors).toEqual([]);
        expect(format_models(report.output).split('\n').sort()).toEqual([
            '__costs__((2.5,-3.0)).', 'grid(0.0).', 'grid(0.1).', 'grid(0.2).', 'grid(0.3).', 'half(3.5).', 'lua(0.5).', 'n(7).', 'ok.', 'take(0.3).',
        ]);
    });

    it('integers after decimals, in the same clingo', async () => {
        const report = await run([ingredient('Optimize', {rules: '{a}. :- not a. #minimize{3@2 : a}.', number: 1, raises: true})]);
        expect(format_models(report.output).split('\n').sort()).toEqual(['__costs__((3,)).', 'a.']);
    });

    it('refuses a sum of integers compared with a decimal', async () => {
        const report = await run([ingredient('Search Models', {rules: '{a; b}.\n:- #sum{1 : a; 2 : b} = 1.0.', number: 1, raises: true})], 'n(1). n(2). n(3).');
        // the line of the rules, not of the program with the input
        expect(report.errors[0]).toContain('#1. Search Models: Line 2, column 25:\n    :- #sum{1 : a; 2 : b} = 1.0.\n');
        expect(report.errors[0]).toContain('\nerror: mixed integers and decimals');
    });

    it('MiniZinc has the same version in Node and in the browser (CDN)', async () => {
        const { readFileSync } = await import('node:fs');
        const { version } = JSON.parse(readFileSync('node_modules/minizinc/package.json', 'utf8'));
        expect(readFileSync('src/lib/operations/MiniZinc.logic.ts', 'utf8')).toContain(`npm/minizinc@${version}/dist/`);
    });

    it('JSON Path tells where the JSON is wrong', async () => {
        const report = await run([ingredient('Encode', {predicate: '__base64__', content: '{\n  "a": [1, 2}\n}'}), ingredient('JSON Path', {query: '$.a'})]);
        expect(report.errors).toEqual(['#2. JSON Path: #1. Encode, line 2, column 13:\n    "a": [1, 2}\n              ^\nerror: expected `,` or `]` but got `}`']);
    });

    describe('MiniZinc', () => {
        const minizinc = (model: string, options = {}) => ingredient('MiniZinc', {model, ...options});

        it('has decimals, in input and in output', async () => {
            const model = 'float: d; float: e; int: n; var 0.0..9.0: x; constraint x = d * e; var 0.0..9.0: y; constraint y = 0.1 + 0.2; array[1..2] of var 0.0..9.0: a; constraint a[1] = d /\\ a[2] = 2.0; var 1..3: k; constraint k = n; solve satisfy;';
            for (const [d, e] of [['1.5', '2.0'], ['float("1.5")', '2'], ['real("1.5")', '2.0']]) {
                const input = `__input__(d,value). __input__(d,${d}). __input__(e,value). __input__(e,${e}). __input__(n,value). __input__(n,3).`;
                const { output, errors } = await run([minizinc(model)], input);
                expect(errors).toEqual([]);
                expect(output[0].map(atom => atom.str.replaceAll(' ', '')).filter(atom => !/value|array/.test(atom)).sort())
                    .toEqual(['__output__("a",1,1.5)', '__output__("a",2,2.0)', '__output__("k",3)', '__output__("x",3.0)', '__output__("y",0.3)']);
            }
        }, 30000);

        it('tells where the error is, also in a model encoded above', async () => {
            const model = 'var 1..3: x;\nconstraint y > 1;';
            const encoded = await run([ingredient('Encode', {predicate: '__base64__', content: model}), minizinc('solve satisfy;')]);
            expect(encoded.errors[0]).toMatch(/^#2\. MiniZinc: #1\. Encode, line 2, column 12:\n {4}constraint y > 1;\n {15}\^\n.*undefined identifier/);
            // no position of its own, but that of the call
            expect((await run([minizinc('var 1..3: x;\nconstraint assert(false, "bad data");')], 'a.')).errors[0]).toMatch(/Line 2, column 12:\n.*\n.*\nerror: bad data/);
            // the data have no position
            expect((await run([minizinc('int: n;')], '__input__(n, array). __input__(n, 1, 2).')).errors[0]).toMatch(/^#1\. MiniZinc: initialisation value for `n'/);
        }, 30000);

        it('computes solutions from the input', async () => {
            const report = await run([minizinc('int: n; var 1..n: x; constraint x * 2 > n; solve satisfy;', {number: 0})],
                '__input__(n, value). __input__(n, 3).');
            expect(report.errors).toEqual([]);
            expect(format_models(report.output)).toBe('__output__("x",value).\n__output__("x",2).\n§\n__output__("x",value).\n__output__("x",3).');
        }, 30000);

        it('gives the best solutions, if there is an objective', async () => {
            const model = 'var 1..9: x; var 1..9: y; constraint x + y <= 10; solve maximize 2 * x + 3 * y;';
            const last = async (number: number) => (await run([minizinc(model, { number })], 'a.')).output.map(part => part.filter(atom => atom.terms[1]?.number).map(atom => atom.terms[1].number));
            expect(await last(1)).toEqual([[1, 9]]);
            expect(await last(2)).toEqual([[2, 8], [1, 9]]);
            expect((await last(0)).length).toBeGreaterThan(2);
        }, 30000);

        it('gives an error, and not a solution that may not be the best, after the timeout', async () => {
            const model = `array[1..150] of var 0..1: x; constraint forall(i in 1..148)(x[i] + x[i+1] + x[i+2] <= 2);
                constraint sum(i in 1..150)((i * 7919 mod 101) * x[i]) <= 3000; solve maximize sum(i in 1..150)((i * 6007 mod 97) * x[i]);`;
            const report = await run([minizinc(model)], 'a.', false, 1);
            expect(report.errors).toEqual(['#1. MiniZinc: TIMEOUT 1 seconds (it can be increased with a Set Timeout ingredient)']);
        }, 30000);

        it('has elements of enums as strings, and nothing for absent values', async () => {
            const report = await run([minizinc('enum A = {P}; enum C = {R, G}; enum D = K(A) ++ {Z}; var C: x; constraint x = G; var set of C: s; constraint s = {R}; var D: d; constraint d = K(P); var opt 1..3: z; constraint absent(z); array[1..2] of var opt 1..3: w; constraint absent(w[1]) /\\ w[2] = 3; solve satisfy;')], 'a.');
            expect(report.errors).toEqual([]);
            expect(report.output[0].map(atom => atom.str.replaceAll('__output__', '')).filter(atom => !/"[a-z]",value/.test(atom)).sort())
                .toEqual(['a', '("d","K(P)")', '("s","R")', '("s",set)', '("w",2,3)', '("w",array)', '("x","G")'].sort());
        }, 30000);

        it('reports errors, and runs again', async () => {
            expect((await run([minizinc('bad bad;')], 'a.')).errors[0]).toBe("#1. MiniZinc: Line 1, column 5:\n    bad bad;\n        ^^^\nerror: syntax error, unexpected identifier, expecting ++ or ':'");
            expect(format_models((await run([minizinc('var {4}: x;')], 'a.')).output)).toContain('__output__("x",4)');
        }, 30000);

        it('is stopped after the timeout', async () => {
            const report = await run([minizinc(`array[1..13] of var 1..12: p;
                constraint forall(i, j in 1..13 where i < j)(p[i] != p[j]); solve satisfy;`)], 'a.', false, 1);
            expect(report.errors).toEqual(['#1. MiniZinc: TIMEOUT 1 seconds (it can be increased with a Set Timeout ingredient)']);
        }, 30000);

        it.each([
            ['UNKNOWN', 1, 0, true], ['SATISFIED', 0, 2, true], ['SATISFIED', 3, 2, true],
            ['SATISFIED', 2, 2, false], ['ALL_SOLUTIONS', 0, 2, false], ['ALL_SOLUTIONS', 3, 2, false], ['UNSATISFIABLE', 1, 0, false],
        ])('stopped by MiniZinc itself: %s, %i asked, %i found', async (status, number, found, stopped) => {
            const errors: string[] = [];
            class Model {
                addString() {}
                solve() {
                    const solve = Promise.resolve({ status });
                    return Object.assign(solve, { cancel() {}, on(event, listener) {
                        for (let x = 1; event === 'solution' && x <= found; x++) {
                            listener({ output: { json: { x } } });
                        }
                    } });
                }
            }
            const context = { config: { clingo_timeout: 5 }, load_minizinc: async () => ({ Model }), error: message => errors.push(message) };
            const output = await minizinc_apply([[]], { model: 'var 1..2: x;', number, output_predicate: '__output__' } as any, context as any);
            expect(errors).toEqual(stopped ? ['TIMEOUT 5 seconds (it can be increased with a Set Timeout ingredient)'] : []);
            expect(output).toHaveLength(stopped ? 0 : found);
        });
    });

    describe('operations on atoms and texts', () => {
        const strings = async (recipe, input = '', encode = false) => {
            const report = await run(recipe, input, encode);
            expect(report.errors).toEqual([]);
            return report.output.map(model => model.map(atom => atom.str));
        };

        it.each(['JSON Path', 'JSON Path Plus'])('%s reads null, decimals and special characters', async (operation) => {
            const json = JSON.stringify({ a: [null, 1.5, 2, 1e-7, true, 'x"y\\z\nw', { k: null, n: [1, 2.5] }] });
            expect((await strings([ingredient(operation, { query: '$.a[*]', output_predicate: 'v' })], json, true))[0].sort()).toEqual([
                'v("x\\"y\\\\z\\nw")', 'v(0.0000001)', 'v(1.5)', 'v(2)', 'v(k(null),n(1,2.5))', 'v(null)', 'v(true)',
            ].sort());
        });

        it('Project Argument keeps the negation', async () => {
            expect(await strings([ingredient('Project Argument', { index: 1 })], '-p(1,2). q(3,4).')).toEqual([['-p(2)', 'q(4)']]);
        });

        it('Wrap accepts negated atoms', async () => {
            expect(await strings([ingredient('Wrap', { predicate: 'w' })], '-q(2). -r.')).toEqual([['w(-q(2))', 'w(-r)']]);
        });

        it('Generate CSV and Select Model tell which number is wrong', async () => {
            expect((await run([ingredient('Generate CSV')], '__cell__(0,1,x).')).errors[0]).toContain('rows and columns must be integers from 1, found __cell__(0,1,x)');
            expect((await run([ingredient('Select Model', { model_index: 0 })], 'a.')).errors[0]).toContain('invalid index 0');
        });

        it('Introspection Terms: @error in a rule', async () => {
            const [model] = await strings([ingredient('Introspection Terms'), ingredient('Search Models', {
                decode_predicate: '__at_term__', rules: 'e(@error("bad %s", 1)). m(@error_message(@error("bad %s", 1))). f(@error_message(@argument(g(1),2))).',
            })], 'a.');
            expect(model.slice(1).sort()).toEqual(['e(error("bad %s",1))', 'f("g(1) has no argument at index 2")', 'm("bad 1")']);
        });

        it('@string_gmatch gives a term for each match', async () => {
            const [model] = await strings([ingredient('Search Models', {
                rules: 'w(@string_gmatch("one two", "%a+")). kv(@string_gmatch("a=1,b=2", "(%a)=(%d)")). none(@string_gmatch("x", "y")).',
            })]);
            expect(model.sort()).toEqual(['kv(("a","1"))', 'kv(("b","2"))', 'w("one")', 'w("two")']);
        });

        it.each(['return 5;', 'return [["a b("]];', 'return [5];'])('Javascript: what is not a list of models is an error (%s)', async (code) => {
            const report = await run_recipe_in_node(
                { input: 'a.', encode_input: false, recipe: [ingredient('Javascript', { code })] } as any,
                { clingo_run, operations: loaded.operations, allow_javascript: true });
            expect(report.errors[0]).toContain('must return a list of models');
        });
    });

    describe('templates', () => {
        const DEFINITION = '__template__("t"). q(X) :- p(X). __end__.';
        const APPLICATION = '__apply_template__("t").';
        const CLOSURE = '__apply_template__("@dumbo/transitive closure", (relation, link)).';
        const search = (rules: string, options = {}) => ingredient('Search Models', {rules, ...options});
        const atoms_of = async (recipe: Parameters<typeof run>[0], input: string) => {
            const report = await run(recipe, input);
            expect(report.errors).toEqual([]);
            return format_models(report.output).split('\n').join(' ').split('. ').map(atom => atom.replace(/\.$/, '')).sort();
        };

        it('are applied only to the program that has them, not by the ingredients below', async () => {
            expect(await atoms_of([search(DEFINITION + APPLICATION), search('p(2).')], 'p(1).')).toEqual(['p(1)', 'p(2)', 'q(1)']);
            expect(await atoms_of([search(CLOSURE), search('link(2,3).')], 'link(1,2).')).toEqual(['closure(1,2)', 'link(1,2)', 'link(2,3)']);
        });

        it('are applied to the input, if they are written there', async () => {
            expect(await atoms_of([search('link(2,3).')], `link(1,2). ${CLOSURE}`)).toEqual(['closure(1,2)', 'link(1,2)', 'link(2,3)']);
        });

        it('are not defined for the ingredients below', async () => {
            expect((await run([search(DEFINITION), search(APPLICATION)], 'p(1).')).errors).toEqual([expect.stringMatching(/^#2\. Search Models: [^]*unknown template: t/)]);
        });

        it('can be a library, encoded once and used by many ingredients', async () => {
            const use = {decode_predicate: '__lib__', echo_encoded_content: true};
            const library = ingredient('Encode', {predicate: '__lib__', content: DEFINITION});
            const atoms = await atoms_of([library, search(APPLICATION, use), search(`r(2). ${APPLICATION.replace(')', ', (p, r), (q, s))')}`, use)], 'p(1).');
            expect(atoms.filter(atom => !atom.startsWith('__lib__'))).toEqual(['p(1)', 'q(1)', 'r(2)', 's(2)']);
        });

        it.each(['Optimize', 'Union', 'Intersection'])('are expanded by %s', async (operation) => {
            expect(await atoms_of([ingredient(operation, {rules: `${CLOSURE}${operation === 'Optimize' ? ' :~ closure(X,Y). [1,X,Y]' : ''}`})], 'link(1,2). link(2,3).')).toContain('closure(1,3)');
        });
    });

    describe('the functions for strings and expressions', () => {
        const output_of = async (recipe: Parameters<typeof run>[0], input = 'n(4).') => {
            const report = await run(recipe, input);
            expect(report.errors).toEqual([]);
            expect(report.warnings).toEqual([]);
            return format_models(report.output);
        };
        const RULES = 'a(@string_concat("x", N)) :- n(N). b(@expr("math.sqrt(", N, ")")) :- n(N).\n#show a/1. #show b/1.';

        it.each(['Search Models', 'Optimize', 'Union', 'Intersection'])('need no ingredient in %s', async (operation) => {
            expect((await output_of([ingredient(operation, {rules: RULES, raises: false})])).split('\n').sort()).toEqual(['a("x4").', 'b(2).']);
        });

        it('have optional arguments, as in Lua', async () => {
            expect(await output_of([ingredient('Search Models', {rules: 'a(@string_sub("hello", 2), @string_find("hello", "l"), @string_match("ab12", "%d+"), @string_byte("A")).'})], ''))
                .toBe('a("ello",3,"12",65).');
        });

        it('leave their place to those of the user, and can be called by them', async () => {
            const script = '#script (lua)\nfunction string_len(s) return 99 end\nfunction twice(s) return string_concat(s, s) end\n#end.\n';
            expect(await output_of([ingredient('Search Models', {rules: `${script}a(@string_len("ab"), @twice("ab")).`})], '')).toBe('a(99,"abab").');
        });

        it('work with templates, also inside of them', async () => {
            const rules = `__apply_template__("@dumbo/transitive closure", (relation, link), (closure, reach)).
__template__("greeting"). hello(@string_concat("hello ", X)) :- who(X). __end__.
__apply_template__("greeting", (who, person)).
name(@string_upper(X)) :- person(X). #show reach/2. #show hello/1. #show name/1.`;
            expect((await output_of([ingredient('Search Models', {rules})], 'link(1,2). link(2,3). person("ann").')).split('\n').sort())
                .toEqual(['hello("hello ann").', 'name("ANN").', 'reach(1,2).', 'reach(1,3).', 'reach(2,3).']);
        });

        it('do not change the lines of the errors', async () => {
            const report = await run([ingredient('Search Models', {rules: 'a(@string_upper("a")).\nb(X) :- c.'})]);
            expect(report.errors[0]).toMatch(/^#1\. Search Models: Line 2, column /);
            const wrong = await run([ingredient('Search Models', {rules: 'a.\nb(@string_split("a")).'})]);
            expect(wrong.warnings[0]).toContain('Line 2, column 3');
        });

        it('are still given by the deprecated ingredients, with their old names, prefixes and predicates', async () => {
            const old = (operation: string, options = {}) => ({...ingredient(`@deprecated/${operation}`, options), operation});
            expect(await output_of([old('Lua String @-terms'), old('Lua Expression @-terms'), ingredient('Search Models', {rules: RULES})])).toBe('a("x4").\nb(2).');
            expect(await output_of([old('Lua String @-terms', {prefix: 's_', encode_predicate: 'lib'}),
                ingredient('Search Models', {rules: 'a(@s_upper("a")).', decode_predicate: 'lib'})], '')).toBe('a("A").');
        });
    });

    it('Timer gives the time, once', async () => {
        const report = await run([ingredient('Timer')], 'a.');
        expect(report.errors).toEqual([]);
        expect(format_models(report.output)).toMatch(/^a\.\n__timer__\(\d+,\d+,\d+\)\.$/);
    });

    it('applies the ingredients in order, skips the ones not applied, stops at stop', async () => {
        const report = await run([
            ingredient('Search Models', {rules: 'b :- a.'}),
            ingredient('Search Models', {rules: 'c :- b.', apply: false}),
            ingredient('Select Predicates', {predicates: ['b'], stop: true}),
            ingredient('Search Models', {rules: 'd.'}),
        ], 'a.');
        expect(format_models(report.output)).toBe('b.');
    });

    it('stops clingo at the timeout, as in the browser, and goes on with a new clingo', async () => {
        const start = Date.now();
        const report = await run([ingredient('Search Models', {rules: PIGEONHOLE})], 'a.', false, 1);
        expect(Date.now() - start).toBeLessThan(5000);
        expect(report.errors).toEqual([
            '#1. Search Models: TIMEOUT 1 seconds (it can be increased with a Set Timeout ingredient)',
        ]);
        // the next run starts a new clingo
        expect((await run([ingredient('Search Models', {rules: 'b :- a.'})], 'a.')).output.map(m => m.map(a => a.str)))
            .toEqual([['a', 'b']]);
    }, 20000);

    it('takes the timeout from Set Timeout ingredients', async () => {
        const start = Date.now();
        const report = await run([
            ingredient('Set Timeout', {seconds: 1}),
            ingredient('Search Models', {rules: PIGEONHOLE}),
        ], '', false, 60);
        expect(Date.now() - start).toBeLessThan(5000);
        expect(report.errors).toEqual([
            '#2. Search Models: TIMEOUT 1 seconds (it can be increased with a Set Timeout ingredient)',
        ]);
    }, 20000);

    describe('SWI Prolog', () => {
        const input = (program: string, query: string, facts = '') => `__program__("${Base64.encode(program)}"). __query__("${Base64.encode(query)}"). ${facts}`;
        const answers = (report: { output: Model[] }) => report.output.map(model => model.filter(({predicate}) => predicate === '__answer__').map(({str}) => str));

        it('answers with terms of clingo, for each model', async () => {
            const report = await run([ingredient('@preview/SWI Prolog'), ingredient('Search Models', {rules: 'found(X) :- __answer__(f(X,(1,2))).'})],
                `${input('p(f(X,[1,2])) :- q(X).', 'p(X)', 'q(a). q("a").')} § ${input('', 'true')} § ${input('', 'fail')}`);
            expect(report.errors).toEqual([]);
            expect(answers(report)).toEqual([['__answer__(f(a,(1,2)))', '__answer__(f("a",(1,2)))'], ['__answer__'], []]);
            expect(report.output[0].map(({str}) => str)).toEqual(expect.arrayContaining(['found(a)', 'found("a")']));
        }, 20000);

        it.each([['l :- l.', 'l'], ['n(0). n(X) :- n(Y), X is Y+1.', 'n(X)'], ['l :- catch(l, _, l), l.', 'l'], ['', 'repeat, fail']])('stops %s at the timeout of clingo', async (program, query) => {
            const start = Date.now();
            const report = await run([ingredient('Set Timeout', {seconds: 1}), ingredient('@preview/SWI Prolog')], input(program, query));
            expect(Date.now() - start).toBeLessThan(8000);
            expect(report.errors).toEqual(['#2. @preview/SWI Prolog: TIMEOUT 1 seconds (it can be increased with a Set Timeout ingredient)']);
        }, 20000);

        it('answers each model on its own', async () => {
            const query = '(seen(_X) -> R = again ; R = first), assertz(seen(1))';
            const report = await run([ingredient('@preview/SWI Prolog')], Array(4).fill(input(':- dynamic seen/1.', query)).join(' § '));
            expect(report.errors).toEqual([]);
            expect(answers(report)).toEqual(Array(4).fill(['__answer__(first)']));
        }, 20000);

        it('gives the first answers of a query without end, and the errors', async () => {
            const some = await run([ingredient('@preview/SWI Prolog', {number: 2})], input('n(0). n(X) :- n(Y), X is Y+1.', 'n(X)'));
            expect(answers(some)).toEqual([['__answer__(0)', '__answer__(1)']]);
            const errors = async (text: string) => (await run([ingredient('@preview/SWI Prolog')], text)).errors.join();
            expect(await errors(input('p(1).\np(2', 'p(X)'))).toContain('Syntax error');
            expect(await errors(input('p(1).', 'zz(X)'))).toBe('#1. @preview/SWI Prolog: Unknown procedure: zz/1');
            expect(await errors('a.')).toContain('There is no query in the model');
            expect(await errors(`${input('p(1).', 'p(X)')} __query__("${Base64.encode('p(Y)')}").`)).toContain('There are 2 atoms __query__ in the model');
            expect(await errors(input(':- halt.', 'true'))).not.toBe('');
        }, 20000);
    });

    it('runs JavaScript operations only if allowed', async () => {
        const code = 'return input.map(model => [...model, {str: `b(${options.value})`}]);';
        const recipe = [ingredient('Javascript', {code, options: {value: 1}})];
        const refused = await run(recipe, 'a.');
        expect(refused.errors[0]).toMatch(/^#1\. Javascript: JavaScript operations run in Node only if allowed/);

        const allowed = await run(recipe, 'a.', false, undefined, true);
        expect(allowed.errors).toEqual([]);
        expect(format_models(allowed.output)).toBe('a.\nb(1).');
    });

    it('does not run commands or JavaScript of the programs of a recipe', async () => {
        const file = join(tmpdir(), `asp-chef-${process.pid}-commands`);
        const lua = (code: string) => run([ingredient('Search Models',
            { rules: `#script (lua)\nfunction f()\n${code}\nend\n#end.\nresult(@f()).`, number: 1, raises: true })]);
        const commands = await lua(`return clingo.String(tostring(os.execute("echo x > ${file}")))`);
        expect(commands.errors).toEqual([]);
        expect(format_models(commands.output)).toBe('result("nil").');
        const files = await lua(`return clingo.String(tostring(io.open("${process.cwd()}/package.json")))`);
        expect(format_models(files.output)).toBe('result("nil").');

        const prolog = (goal: string) => run([ingredient('@preview/SWI Prolog')], [['__program__', ':- use_module(library(wasm)).'],
            ['__query__', `catch((${goal}, R = done), _, R = failed), X = R`]].map(([predicate, text]) => `${predicate}("${Base64.encode(text)}").`).join(' '));
        for (const [goal, expected] of [['true', 'done'], [`shell('echo x > ${file}', 0)`, 'failed'], ['_ := eval("globalThis.reached = 1")', 'failed'],
            ['js_script("globalThis.reached = 1", [])', 'failed']]) {
            expect(format_models((await prolog(goal)).output), goal).toContain(expected);
        }
        expect((globalThis as any).reached).toBeUndefined();
        expect(existsSync(file)).toBe(false);
    });

    it('stops JavaScript operations at the timeout', async () => {
        const start = Date.now();
        const report = await run([ingredient('Javascript', {code: 'while (true) {}'})], 'a.', false, 1, true);
        expect(Date.now() - start).toBeLessThan(5000);
        expect(report.errors).toEqual([
            '#1. Javascript: TIMEOUT 1 seconds (it can be increased with a Set Timeout ingredient)',
        ]);
    }, 20000);

    it('reports errors of JavaScript operations', async () => {
        const report = await run([ingredient('Javascript', {code: 'throw new Error("boom")'})], 'a.', false, undefined, true);
        expect(report.errors).toEqual(['#1. Javascript: Line 1, column 7:\n    throw new Error("boom")\n          ^^^\nError: boom']);
    });

    describe('Python', () => {
        const python = (code: string, input = 'a.', { options = {}, timeout = undefined as number | undefined } = {}) =>
            run([ingredient('Set Timeout', {seconds: timeout ?? 5}), ingredient('@preview/Python', {code, options})], input, false, undefined, false, true);
        const output = async (...args: Parameters<typeof python>) => {
            const report = await python(...args);
            expect(report.errors).toEqual([]);
            return format_models(report.output);
        };
        const error = async (code: string, timeout?: number) => (await python(code, 'a.', {timeout})).errors.join().replace(/^#2\. @preview\/Python: /, '');

        it('runs only if allowed', async () => {
            const report = await run([ingredient('@preview/Python', {code: 'return input'})], 'a.', false, undefined, true);
            expect(report.errors[0]).toMatch(/^#1\. @preview\/Python: Python operations run in Node only if allowed/);
        });

        it('gets atoms and terms, with their numbers', async () => {
            const code = [
                'def show(term):',
                '    return f"{type(term.number).__name__}:{term.number}" if term.number is not None else term.string or term["functor"]',
                'text = """two',
                'lines"""',
                'assert text == "two\\nlines"',
                'return [[{"str": f\'got("{" ".join(show(t) for t in atom.terms)}",{len(model)})\'} for atom in model] for model in input]',
            ].join('\n');
            expect(await output(code, 'p(1,"b",1.0,f(c)). § q(123456789012345678901).'))
                .toBe('got("int:1 b float:1.0 f",1).\n§\ngot("int:123456789012345678901",1).');
        }, 30000);

        it('takes tuples, sets and generators, and can wait', async () => {
            expect(await output('import asyncio\nawait asyncio.sleep(0)\nreturn ((atom for atom in model) for model in input)')).toBe('a.');
            expect(await output('return {}.values()')).toBe('');
        }, 30000);

        it('downloads the libraries that the code imports', async () => {
            expect(await output('import networkx as nx\nreturn [[{"str": f"n({len(nx.path_graph(3))})"}]]')).toBe('n(3).');
        }, 60000);

        it('leaves no variables for the next run', async () => {
            const code = 'global x\ntry:\n    x += 1\nexcept NameError:\n    x = 1\nreturn [[{"str": f"x({x})"}]]';
            const report = await run([ingredient('@preview/Python', {code}), ingredient('@preview/Python', {code})], '', false, undefined, false, true);
            expect(format_models(report.output)).toBe('x(1).');
        }, 30000);

        it('gets the default values of the options that the recipe does not have', async () => {
            const code = 'if options == "DESCRIBE":\n    return {"name": "N", "options": ["A|number||10", "B|bool||true", "C|text||c"]}\n' +
                'return [[{"str": f\'o("{options["A"]}","{options["B"]}","{options["C"]}")\'}]]';
            expect(await output(code, '', {options: {C: 'mine'}})).toBe('o("10","True","mine").');
        }, 30000);

        it('tells where the errors are', async () => {
            expect(await error('x = 1\ny = "è" + foo(x)')).toBe('Line 2, column 11:\n    y = "è" + foo(x)\n              ^^^\nNameError: name \'foo\' is not defined');
            expect(await error('x = 1\nreturn x +')).toMatch(/^Line 2, column 1\d:\n {4}return x \+\n +\^+\nSyntaxError: invalid syntax/);
            expect(await error('import json\n\njson.loads("{")')).toMatch(/^Line 3, column 1:\n[^\n]*\n[^\n]*\n(json\.decoder\.)?JSONDecodeError/);
            expect(await error('input')).toBe('The code returned nothing (is a return statement missing?)');
            expect(await error('return input[0]')).toContain('model 1 is the atom a (to give one model');
            expect(await error('yield input')).toContain('not yield them');
            expect(await error('raise SystemExit(3)')).toContain('SystemExit: 3');
            expect(await error('def f(): return f()\nf()')).toContain('RecursionError');
        }, 60000);

        it('is stopped at the timeout, that does not count its start', async () => {
            expect(await error('while True: pass', 0.5)).toBe('TIMEOUT 0.5 seconds (it can be increased with a Set Timeout ingredient)');
        }, 30000);
    });

    it('gives JavaScript the default values of the options that the recipe does not have', async () => {
        const code = 'if (options === "DESCRIBE") return ["A|number||10", "B|bool||true", "C|text||c"];\n' +
            'return [[{str: `o("${options.A}","${options.B}","${options.C}")`}]];';
        const report = await run([ingredient('Javascript', {code, options: {C: 'mine'}})], '', false, undefined, true);
        expect(report.errors).toEqual([]);
        expect(format_models(report.output)).toBe('o("10","true","mine").');
    });

    it('expands Mustache queries', async () => {
        const report = await run([
            ingredient('Expand Mustache Queries'),
        ], `__base64__("${Base64.encode('Hi {{= (X,) : person(X) }}!')}"). person(alice).`);
        expect(report.errors).toEqual([]);
        expect(format_decoded_models(report.output)).toContain('Hi alice!');
    });

    it('reports errors of ingredients, and goes on', async () => {
        const report = await run([ingredient('Search Models', {rules: 'syntax error'})], 'a.');
        expect(report.errors.length).toBe(1);
        expect(report.errors[0]).toMatch(/^#1\. Search Models: /);
    });

    it('fails on unknown operations', async () => {
        const report = await run([{id: 'x', operation: 'No Such Operation', options: {apply: true}}]);
        expect(report.errors).toEqual(['#1. No Such Operation: Unknown operation: No Such Operation']);
        expect(format_models(report.output)).toBe('Stopped at #1. No Such Operation.\nError: Unknown operation: No Such Operation.');
    });

    it('runs nested recipes, with renamed predicates', async () => {
        const nested = 'https://asp-chef.alviano.net/#' + encode_recipe_json({
            recipe: [ingredient('Search Models', {rules: 'out(X) :- in(X).'}), ingredient('Select Predicates', {predicates: ['out']})],
        });
        const report = await run([ingredient('Recipe', {url: nested, predicate_mapping: [['in', 'a']]})], 'a(1). a(2).');
        expect(report.errors).toEqual([]);
        expect(format_models(report.output)).toBe('out(1).\nout(2).');
    });

    it('stops a nested recipe at its errors, and the recipe', async () => {
        const nested = 'https://asp-chef.alviano.net/#' + encode_recipe_json({
            recipe: [ingredient('Search Models', {rules: 'b :- a.'}), {id: 'x', operation: 'No Such Operation', options: {apply: true}}],
        });
        const report = await run([ingredient('Recipe', {url: nested})], 'a.');
        expect(report.errors).toEqual(['#1. No Such Operation: Unknown operation: No Such Operation']);
        expect(format_models(report.output)).toBe('Stopped at #1. Recipe.\nError: Unknown operation: No Such Operation.');
    });

    describe('an error of an ingredient', () => {
        const search = (rules: string, options = {}) => ingredient('Search Models', {rules, number: 1, raises: true, ...options});
        const go_on = {on_error: 'continue'};
        const output = async (recipe: Ingredient[], input = 'a. § b.') => {
            const report = await run(recipe, input);
            return [format_models(report.output), report.errors.length];
        };

        it('stops the recipe', async () => {
            expect(await output([search('c.'), search(':- a.'), search('d.')]))
                .toEqual(['Stopped at #2. Search Models.\nError: Expecting 1 models, found 0.', 1]);
        });

        it('leaves the other models, if the ingredient goes on', async () => {
            expect(await output([search(':- a.', go_on), search('d.')])).toEqual(['b.\nd.', 1]);
            expect(await output([search(':- a. :- b.', go_on), search('d.')])).toEqual(['', 2]);
        });

        it('leaves no models if the operation throws, and the ingredient goes on', async () => {
            const unknown = {id: 'x', operation: 'No Such Operation', options: {apply: true, ...go_on}};
            expect(await output([unknown, search('d.')])).toEqual(['', 1]);
        });

        it('leaves the input, if the operation gives it back', async () => {
            expect(await output([ingredient('GitHub', {url: 'https://example.com/x', ...go_on})], 'a.')).toEqual(['a.', 1]);
            expect((await output([ingredient('GitHub', {url: 'https://example.com/x'})], 'a.'))[0]).toContain('Stopped at #1. GitHub');
        });

        it('is ignored in recipes with Remove Errors below, but not after a stop, or for other errors', async () => {
            const remove = (filter = '', options = {}) => ({...ingredient('@deprecated/Remove Errors', {filter, ...options}), operation: 'Remove Errors'});
            expect(await output([search(':- a.'), search('d.'), remove()])).toEqual(['b.\nd.', 1]);
            expect(await output([search(':- a.'), remove('expecting')])).toEqual(['b.', 1]);
            for (const recipe of [[search(':- a.'), remove('timeout')], [search(':- a.', {stop: true}), remove()],
                [search(':- a.'), remove('', {apply: false})], [remove(), search(':- a.')]]) {
                expect((await output(recipe))[0]).toMatch(/^Stopped at/);
            }
        });

        it('in a nested recipe that goes on does not stop the recipe', async () => {
            const nested = 'https://asp-chef.alviano.net/#' + encode_recipe_json({recipe: [search(':- a.', go_on), search('c.')]});
            expect(await output([ingredient('Recipe', {url: nested}), search('d.')])).toEqual(['b.\nc.\nd.', 1]);
        });
    });

    it('runs a recipe from a link', async () => {
        const hash = '#' + compress({
            input: ['a.'],
            recipe: [ingredient('Search Models', {rules: 'b :- a.'})],
        }) + '!';
        const data = decode_recipe_hash(hash);
        expect(data.input).toBe('a.');
        const report = await run_recipe_in_node(data, {clingo_run, operations: loaded.operations});
        expect(format_models(report.output)).toBe('a.\nb.');
    });
});
