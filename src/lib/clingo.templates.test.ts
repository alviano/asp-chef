// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import clingo from './clingo6/clingo.js';
import clingo64 from './clingo6/clingo64.js';
import clingo_dl from './clingo6/clingo-dl.js';
import clingo_dl64 from './clingo6/clingo-dl64.js';
import clingcon from './clingo6/clingcon.js';
import clingcon64 from './clingo6/clingcon64.js';
import clingo_lpx from './clingo6/clingo-lpx.js';
import clingo_lpx64 from './clingo6/clingo-lpx64.js';
import { init, type RunFunction } from '$lib/clingo.module';
import { parse_atom } from '$lib/core/atoms';
import { ClingoCalls } from '$lib/core/clingo';
import { core_templates, templates_for, to_clingo_5, type TemplateLibrary } from '$lib/core/templates';

const library: TemplateLibrary = JSON.parse(readFileSync('src/lib/clingo6/templates.json', 'utf8'));
// what dumbo-asp gives for the examples and the tests of its templates, and for other programs (clingo6/templates.py)
const all_cases: { name: string, program: string, expansion?: string[], error?: string, answers?: { models: string[][], cost: number[] } }[] =
    JSON.parse(gunzipSync(readFileSync('clingo6/templates.expected.json.gz')).toString());

const cases = all_cases.filter(({ error }) => error === undefined);
const refused = all_cases.filter(({ error }) => error !== undefined);

const FLIPPED: Record<string, string> = { '=': '=', '!=': '!=', '<=': '>=', '<': '>', '>=': '<=', '>': '<' };
/** The name of a static predicate, or of a local variable of a theory, without the part that is generated. */
const static_name = (atom: string) => atom.replace(/^(_static_\w+|__value__\(__\w+)_(h[0-9a-f]{8}|t)_(?=\d)/, '$1_ID_');
/** dumbo-asp writes #minimize and #maximize as weak constraints. */
function weak_constraints(line: string): string[] {
    const [, sign, elements] = /^#(min|max)imize \{ (.*) \}\.$/.exec(line.trim()) ?? [];
    return elements === undefined ? [line] : elements.split('; ').map((element) => {
        const [, weight, priority = '0', terms, body] = /^([^,@:]+)(?:@([^,:]+))?((?:,[^:]*)?): (.*)$/.exec(element);
        return `:~ ${body.replace(/, (?=not |[a-z_]+\()/g, '; ')}. [${sign === 'max' ? '-' : ''}${weight}@${priority}${terms}]`;
    });
}
/** The lines of a program, without the differences between how clingo 5 (dumbo-asp) and clingo 6 write the same rule. */
const normal = (program: string) => program.split('\n').flatMap(weak_constraints).map(line => line.trim()).filter(line => line && line !== '#program base.').map(line => line
    .replace(/_(h[0-9a-f]{8}|t)_(?=\d)/g, '_ID_')
    .replace(/^(&\w+ \{ )\((.*?)\)(?=:| \})/, '$1$2').replace('<= (- D)', '<= - D')
    .replace('((0,1);(0,-1);(1,0);(-1,0))', '(0,1;0,-1;1,0;-1,0)')
    .replace(/(; not __debug_off__)+(?=[;.])/g, '; not __debug_off__').replace(':- not __debug_off__; not __debug_off__.', ':- not __debug_off__.')
    // the bound of an aggregate: 1 = #count{...}, or #count{...} = 1
    .replace(/(?:(?<= )|^)(?!not )([^;:{} ][^;:{}]*?) (=|!=|<=|<|>=|>) ((?:#(?:count|sum|sum\+|min|max) )?\{[^{}]*\})(?=[;.]| :-)/g,
        (_, bound, relation, aggregate) => `${aggregate} ${FLIPPED[relation]} ${bound}`));

describe.each([['clingo', clingo, clingo_dl, clingcon, clingo_lpx], ['clingo with 64-bit addresses', clingo64, clingo_dl64, clingcon64, clingo_lpx64]])('templates in %s', (_name, factory, with_dl, with_clingcon, with_lpx) => {
    let run: RunFunction;
    let calls: ClingoCalls;
    let loaded = 0;

    beforeAll(async () => {
        run = await init(factory, {
            templates: async () => {
                loaded++;
                return library;
            },
            theories: { dl: async () => ({ factory: with_dl }), clingcon: async () => ({ factory: with_clingcon }), lpx: async () => ({ factory: with_lpx }) },
        });
        calls = new ClingoCalls(run);
    });
    const model = async (program: string) => (await calls.search_model(program)).filter(atom => !atom.startsWith('__')).sort();

    it('loads the templates of dumbo-asp only if the program names one', async () => {
        expect(await model('a. b("__apply_template__").')).toEqual(['a', 'b("__apply_template__")']);
        expect(await model('__template__("mine"). q(X) :- p(X). __end__. __apply_template__("mine"). p(1).')).toEqual(['p(1)', 'q(1)']);
        expect(loaded).toBe(0);
        expect(await model('link(1,2). link(2,3). __apply_template__("@dumbo/transitive closure", (relation, link), (closure, reach)).'))
            .toEqual(['link(1,2)', 'link(2,3)', 'reach(1,2)', 'reach(1,3)', 'reach(2,3)']);
        expect(loaded).toBe(1);
    });

    it('gives the same rules as dumbo-asp, for all its examples and tests, and on other programs', async () => {
        expect(cases.length).toBeGreaterThan(700);
        const different: unknown[] = [];
        for (const { name, program, expansion } of cases) {
            const [ours, theirs] = [await calls.expand_templates(program), await calls.expand_templates(expansion.join('\n'))].map(normal);
            // the options of a theory: dumbo-asp gives them apart, not in the program
            const rules = ours.filter(rule => !/^__theory__\(\w+,/.test(rule));
            if (JSON.stringify(rules) !== JSON.stringify(theirs)) {
                different.push({ name, ours, theirs });
            }
        }
        expect(different).toEqual([]);
    }, 60000);

    it('gives the same answer sets and costs as dumbo-asp', async () => {
        // the values of clingo-lpx have also a number here; there, integers are numbers
        const as_in_dumbo = (atom: string) => atom.replace(/^(__value__\(.*),"([^"]*)",[^,]*\)$/, (_, start, value) => `${start},${/^-?\d+$/.test(value) ? value : `"${value}"`})`);
        const solved = cases.filter(({ answers }) => answers);
        expect(solved.length).toBeGreaterThan(700);
        const different: unknown[] = [];
        for (const { name, program, answers } of solved) {
            const models = await calls.search_optimal_models(program, 0, false, '__cost').catch(error => [[`${error.message ?? error}`]]);
            const cost = models[0]?.find(atom => atom.startsWith('__cost(('));
            const found = {
                // each one once: they can differ on local predicates only
                models: [...new Set(models.map(atoms => JSON.stringify(atoms.filter(atom => !/^-?__(?!value__)/.test(atom)).map(static_name).map(as_in_dumbo).sort())))].sort(),
                // dumbo-asp does not give that of clingo-lpx
                cost: cost && !name.startsWith('@dumbo/lpx') ? cost.slice('__cost(('.length, -2).split(',').filter(x => x).map(Number) : [],
            };
            const expected = { models: answers.models.map(atoms => JSON.stringify(atoms.map(static_name).sort())).sort(), cost: answers.cost };
            if (JSON.stringify(found) !== JSON.stringify(expected)) {
                different.push({ name, found, expected });
            }
        }
        expect(different).toEqual([]);
    }, 60000);

    it.each(refused.map(({ name, program, error }) => [name, program, error]))('refuses what dumbo-asp refuses: %s', async (_, program, error) => {
        expect((await run(program) as { Error: string }).Error).toContain(error);
    });

    it('stops templates that grow exponentially', async () => {
        const program = (n: number) => `__template__("lol0"). lol. __end__.
${Array.from({ length: n }, (_, i) => `__template__("lol${i + 1}"). __apply_template__("lol${i}"). __apply_template__("lol${i}"). __end__.`).join('\n')}
__apply_template__("lol${n}").`;
        expect(await model(program(4))).toEqual(['lol']);
        expect((await run(program(40)) as { Error: string }).Error).toContain('the templates give more than 100000 rules');
        expect(await model('a.')).toEqual(['a']);
    }, 30000);

    it('solves the examples of the templates', async () => {
        let checked = 0;
        for (const [name, { example, text }] of Object.entries(library.templates)) {
            // other solvers, programs that are grounded step by step, and models that dumbo-asp filters
            if (!/__expect_(model|true)__\(/.test(example) || /^__theory__/m.test(text) || example.includes('__expect_horizon__')) continue;
            const atoms = await calls.cautious_consequences(example).catch((error) => {
                throw new Error(`${name}: ${error.message ?? error}`);
            });
            if (atoms.some(atom => atom.startsWith('__preferred__'))) continue;
            for (const fact of atoms.filter(atom => /^__expect_(model|true)__\(/.test(atom)).map(parse_atom)) {
                expect(atoms, name).toEqual(expect.arrayContaining(fact.terms.map(term => term.str)));
                checked++;
            }
        }
        expect(checked).toBeGreaterThan(100);
    }, 60000);

    it('keeps the statements of the program, and scripts', async () => {
        expect(await model(`#const n = 2.
__template__("copy"). q(@double(X)) :- p(X). #const m = 1. #defined r/1. __end__.
#script (lua) function double(x) return x.number*n_times end n_times = 2 #end.
p(1..n). r(1.5).
__apply_template__("copy", (q, s)). __apply_template__("copy", (q, t)).
#show s/1. #show t/1. #show r/1.`)).toEqual(['r(1.5)', 's(2)', 's(4)', 't(2)', 't(4)']);
    });

    it('gives other names to local predicates in each application, and in each program', async () => {
        const program = '__template__("t"). __x(X) :- p(X). q(X) :- __x(X). __end__. __apply_template__("t"). __apply_template__("t", (p,p2), (q,q2)). p(1). p2(2).';
        const locals = async (text: string) => (await calls.search_model(text)).filter(atom => atom.startsWith('__x')).sort();
        const [first, second] = await locals(program);
        expect(first).toMatch(/^__x_h[0-9a-f]{8}_2\(1\)$/);
        expect(second).toMatch(/^__x_h[0-9a-f]{8}_3\(2\)$/);
        expect(await locals(program)).toEqual([first, second]);
        expect(await locals(`${program} p(3).`)).not.toContain(first);
    });

    it.each([
        ['a.\n__apply_template__("@dumbo/nothing").', '<string>:2:1', 'unknown template: @dumbo/nothing'],
        ['a.\n__apply_template__("@dumbo/transitive closure", (links, link)).', '<string>:2:1', 'the mapping renames links, which the template does not have'],
        ['link(1,2,3).\n__apply_template__("@dumbo/transitive closure", (relation, link)).', '<string>:2:1', 'the program has link/3'],
        ['__template__("x").\na.', '<string>:1:1', 'missing __end__ of the template x'],
        ['__template__("x").\nq(X) :- p.\n__end__.\n__apply_template__("x").', '<string>:2:', 'unsafe'],
        ['__apply_template__(x).', '<string>:1:1', 'expected __apply_template__("name"'],
        ['a.\n__apply_template__("x") :- a.', '<string>:2:1', '__apply_template__ must be a fact'],
        // dumbo-asp leaves them as atoms, that the next ingredient would apply
        ...['{__apply_template__("x")} = 1.', '{b; __apply_template__("x") : a}.', 'b; __apply_template__("x").', '__apply_template__("x") : a.', '__apply_template__("x";"y").']
            .map(rule => [`a.\n${rule}`, '<string>:2:1', '__apply_template__ must be a fact, without alternatives']),
        ['__template__("x"). {__apply_template__("y")}. __end__.', '<string>:1:20', '__apply_template__ must be a fact, without alternatives'],
        ['{__template__("x")}.', '<string>:1:1', '__template__ must be a fact, without alternatives'],
        ['a :- b(.\n__apply_template__("x").', '<string>:1:8', 'expected one of'],
    ])('says where the error is: %s', async (program, place, message) => {
        const result = await run(program) as { Error: string };
        expect(result.Error).toContain(place);
        expect(result.Error).toContain(message);
        expect(await model('a.')).toEqual(['a']);
    });

    it('works with the other ways to call clingo', async () => {
        const program = '1 {a(1..3)}. __apply_template__("@dumbo/transitive closure", (relation, r)). r(1,2). #minimize{1,X : a(X)}.';
        expect(await calls.search_optimal_models(program, 0, false)).toHaveLength(3);
        expect(await calls.cautious_consequences(program)).toContain('closure(1,2)');
        expect((await calls.reify_program(program)).some(fact => fact.startsWith('output(closure(1,2),'))).toBe(true);
    });
});

it('picks the core templates that a program names', async () => {
    const load = async () => library;
    expect(await templates_for('a.', load)).toBe('');
    const text = await templates_for('__apply_template__("@dumbo/transitive closure"). __apply_template__("@dumbo/nothing").', load);
    expect(text.match(/^__template__\(.*$/gm)).toEqual(['__template__("@dumbo/transitive closure").']);
});

it('writes a program for clingo 5', () => {
    expect(to_clingo_5('a :- not p(*,X); not q(*). b(2*X,"(*)") :- c(X).')).toBe('a :- not p(_,X); not q(_). b(2*X,"(*)") :- c(X).');
});

describe('descriptions of templates', () => {
    it('are those of the library, without the facts on them', async () => {
        const templates = await core_templates();
        expect(templates.length).toBe(Object.keys(library.templates).length);
        expect(templates.find(({ name }) => name === '@dumbo/reachable nodes')).toEqual({
            name: '@dumbo/reachable nodes',
            documentation: 'Compute the nodes reached from the node(s) in `start/1`.\nReached nodes are stored in `reach/1`.',
            predicates: ['link/2', 'reach/1', 'start/1'],
            program: 'reach(X) :- start(X).\nreach(Y) :- reach(X), link(X,Y).',
        });
        expect(templates.filter(({ program }) => /__(template|static_id|end|application_part)__/.test(program))).toEqual([]);
    });

    it('have the same predicates as in dumbo-asp', async () => {
        const calls = new ClingoCalls(await init(clingo, { templates: async () => library }));
        const templates = (await core_templates()).filter(({ program }) => !program.includes('#program'));
        const found = await calls.describe_templates(templates.map(({ name, program }) =>
            `__template__(${JSON.stringify(`copy of ${name}`)}).\n${program}\n__end__.`).join('\n'));
        expect(templates.length).toBeGreaterThan(250);
        expect(found.map(({ name, predicates }) => [name, predicates])).toEqual(templates.map(({ name, predicates }) => [`copy of ${name}`, predicates]));
    });

    it.each([['32', clingo], ['64', clingo64]])('are read from a program (%s bits)', async (_, engine) => {
        const calls = new ClingoCalls(await init(engine, { templates: async () => library }));
        const text = 'Says "hi" \\ è\tthere';
        expect(await calls.describe_templates(`a. b :- a.
__template__("mine \\"1\\""). __doc__("Says \\"hi\\" \\\\ è\tthere", "Second line."). __input__(p(X), "the input"). q(X) :- p(X), not __x(X). __x(1). __end__.
__template__("both"). __apply_template__("@dumbo/transitive closure", (closure, reach)). r :- not -s(1). __end__.
__apply_template__("both").`)).toEqual([
            { name: 'both', documentation: '', predicates: ['r/0', 'reach/2', 'relation/2', 's/1'], program: expect.stringContaining('reach(X,Y) :- relation(X,Y).') },
            { name: 'mine "1"', documentation: `${text}\nSecond line.`, predicates: ['p/1', 'q/1'], program: 'q(X) :- p(X); not __x(X).\n__x(1).' },
        ]);
        expect(await calls.describe_templates('a.')).toEqual([]);
        await expect(calls.describe_templates('__template__("t"). a.')).rejects.toThrow('missing __end__ of the template t');
        await expect(calls.describe_templates('__template__("t"). __doc__(1). __end__.')).rejects.toThrow('expected __doc__("text")');
    });
});
