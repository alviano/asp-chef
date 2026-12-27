// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { parse_atom } from '$lib/core/atoms';
import { load_prolog, type PrologMessage, PrologRunner, term_of_atom } from './prolog';

const answers = async (query: string, { program = '', facts = [], number = 0 }: { program?: string, facts?: string[], number?: number } = {}) =>
    (await load_prolog())({ program, facts: facts.map(fact => term_of_atom(parse_atom(fact))), query, number }).map(terms => terms.join(' '));
const problem = (query: string, program = '') => answers(query, { program }).then(found => ({ found }), error => error.problem ?? error);

describe('the answers of Prolog', () => {
    it.each([
        ['X is 7/2.0', '3.5'], ['X is 6/2.0', '3.0'], ['X is 6/2', '3'], ['X is 1.0e-9', '0.000000001'], ['X is 2**40', '1099511627776'],
        ['X is 1.0e30', '1000000000000000000000000000000.0'], ['X is inf', 'real("Infinity")'], ['X is -inf', 'real("-Infinity")'],
        ['X is 0.1+0.2', '0.3'], ['X is 4.35*100', '435.0'], ['X is 1/3.0', '0.333333333333333'], ['X is 2**53-1', '9007199254740991'],
        ['X is 2**70', '"1180591620717411303424"'], ['X = -3', '-3'],
        // constants and strings are not the same for clingo
        ['X = "a", Y = b', '"a" b'], ["X = 'Hello world'", '"Hello world"'], ["X = 'Rome'", '"Rome"'], ['X = +', '"+"'], ['X = not', '"not"'], ["X = '_a1'", '_a1'],
        ['X = "say \\"hi\\"\\nto all"', '"say \\"hi\\"\\nto all"'],
        // only the escapes of clingo
        ['X = "a\\tb"', '"a\tb"'], ['X = "a\\\\"', '"a\\\\"'], ['X = not(a)', '"not(a)"'], ['X = f(not(a))', 'f("not(a)")'], ["X = ''", '""'],
        ['X = f(a,g(1.0,"b"))', 'f(a,g(1.0,"b"))'], ['X = [1,2.5,3.0]', '(1,2.5,3.0)'], ['X = [a]', '(a,)'], ['X = []', '()'], ['X = [[1,2],[]]', '((1,2),())'],
        ['X = (a,b,c)', '(a,b,c)'], ['X = f((1,2))', 'f((1,2))'], ['X = a-1', '"a-1"'], ['X = f(1+2)', 'f("1+2")'],
        // the variables are in alphabetical order, without those that start with _
        ['B = 1, A = 2, _C = 3.', '2 1'],
    ])('%s', async (query, terms) => {
        expect(await answers(query)).toEqual([terms]);
        const atom = `p(${terms.replaceAll(/ (?=[1b])/g, ',')})`;
        expect(parse_atom(atom).str).toBe(atom);
    });

    it('are one for each solution, without repetitions, up to a number', async () => {
        const program = 'n(0). n(X) :- n(Y), X is Y+1. two(1). two(2). two(1).';
        expect(await answers('two(X)', { program })).toEqual(['1', '2']);
        expect(await answers('n(X)', { program, number: 3 })).toEqual(['0', '1', '2']);
        expect(await answers('two(3)', { program })).toEqual([]);
        expect(await answers('two(1)', { program })).toEqual(['']);
        expect(await answers('two(_X)', { program })).toEqual(['']);
    });

    it('use the atoms that are facts for Prolog, also of a predicate of the program', async () => {
        const facts = ['p(b)', 'q("a b",f(1),(1,2))', '-p(c)', 'number(5)', '__base64__("eA==")', 'end_of_file', 'p(1.5)', 'on'];
        const program = 'p(a).\nr(X) :- p(X), on.';
        expect(await answers('r(X)', { program, facts })).toEqual(['a', 'b', '1.5']);
        expect(await answers('q(X,Y,Z), -p(W)', { program, facts })).toEqual(['c "a b" f(1) (1,2)']);
        expect(await answers('p(X)', { facts: ['p(1)'] })).toEqual(['1']);
    });

    it('have all the atoms, also with names that are not so in Prolog, or are operators', async () => {
        const terms = ["a'", '_x', "_'x(1)", 'rem', 'dynamic(false,(b,public,(219,rem)))', '(a,)', '()', 'f((),(1,))', '((1,2),3)', '"\\\\ \\" \\n % \'"', '-1', '-1.5', 'end_of_file', 'nil(xor)', '100000000000'];
        const found = await answers('p(_N, X)', { facts: terms.map((term, index) => `p(${index},${term})`) });
        // Prolog has no difference between (b,public,(219,rem)) and (b,public,219,rem)
        expect(found).toEqual(terms.map(term => term.replace('(219,rem)', '219,rem')));
        expect(await answers("'__base64__'(X), '_y', -a(Z)", { facts: ['__base64__("eA==")', '_y', '-a(1)'] })).toEqual(['"eA==" 1']);
    });

    it('can use the libraries, and constraints', async () => {
        const program = ':- use_module(library(clpfd)).\n:- use_module(library(dcg/basics)).\nxy(X,Y) :- [X,Y] ins 1..9, X*Y #= 21, X #< Y.\nnum(N) --> "n=", integer(N).';
        expect(await answers('xy(X,Y), label([X,Y])', { program })).toEqual(['3 7']);
        expect(await answers('string_codes("n=42", C_), phrase(num(N), C_)'.replaceAll('C_', '_C'), { program })).toEqual(['42']);
        expect(await answers('findall(X_, member(X_,[1,2]), L), sum_list(L, S)'.replaceAll('X_', '_X'))).toEqual(['(1,2) 3']);
        expect(await problem('X #> 3', program)).toMatchObject({ message: expect.stringContaining('The variable X of the query has no value') });
    });
});

describe('the problems of Prolog', () => {
    it('in the program, with the line', async () => {
        expect(await problem('q(X)', 'ok(1).\np(a. q(b).\nq(c).')).toMatchObject({ source: 'program', line: 2, message: expect.stringContaining('Syntax error') });
        expect(await problem('q(X)', 'q(1)')).toMatchObject({ source: 'program', message: expect.stringContaining('Syntax error') });
        expect(await problem('q(X)', 'q(1).\n\natom(b).')).toMatchObject({ source: 'program', line: 3, message: expect.stringContaining('No permission') });
        expect(await problem('q(X)', 'q(1).\n:- use_module(library(nope)).')).toMatchObject({ source: 'program', line: 2, message: expect.stringContaining('nope') });
    });

    it('in the query, and when it runs', async () => {
        expect(await problem('p(X')).toMatchObject({ source: 'query', line: 1, message: expect.stringContaining('Syntax error') });
        expect(await problem('p(X). p(Y).', 'p(1).')).toMatchObject({ message: expect.stringContaining('more than one query') });
        expect(await problem('p(X). p(Y)', 'p(1).')).toMatchObject({ source: 'query' });
        expect(await problem('% p(X).')).toMatchObject({ message: 'The query is empty' });
        expect(await answers('p(X) % all of them', { program: 'p(1).' })).toEqual(['1']);
        expect(await problem('halt')).toEqual({ message: expect.stringContaining('with halt') });
        expect(await problem('X=1', ':- halt.')).toEqual({ message: expect.stringContaining('with halt') });
        expect(await problem('zz(X)')).toEqual({ message: 'Unknown procedure: zz/1' });
        expect(await problem('len(X)', 'len(X) :- atom_length(_, X).')).toEqual({ message: 'atom_length/2: Arguments are not sufficiently instantiated' });
        expect(await problem('X = f(X)')).toEqual({ message: expect.stringContaining('contains itself') });
        expect(await problem('X = 1', 'p(1).\n:- initialization(main).\nmain :- atom_length(_, _).')).toMatchObject({ source: 'program', line: 2, message: expect.stringContaining('atom_length/2') });
        expect(await problem('X is foo+1')).toMatchObject({ message: expect.stringContaining('foo/0') });
        expect(await problem('throw(my_error)')).toMatchObject({ message: expect.stringContaining('my_error') });
        expect(await problem('l(X)', 'l(X) :- l(Y), X is Y+1.')).toMatchObject({ message: expect.stringMatching(/^Out of memory/) });
        expect(await problem('p(X)', 'p(f(_)).')).toMatchObject({ message: expect.stringContaining('call it _X') });
    }, 30000);     // it fills the memory
});

it('what a program prints goes to the console, up to some lines', async () => {
    const console_warn = vi.spyOn(console, 'warn').mockImplementation(() => { /* counted */ });
    expect(await answers('writeln(hello), forall(between(1, 5000, X), writeln(X))'.replaceAll('X', '_X'))).toEqual(['']);
    expect(console_warn.mock.calls[0]).toEqual(['hello']);
    expect(console_warn).toHaveBeenCalledTimes(1000);
    console_warn.mockRestore();
});

describe('the runner of Prolog', () => {
    const task = (query: string) => ({ program: '', facts: [], query, number: 0 });
    /** Workers that answer with the query, or never. */
    function runner() {
        const log: string[] = [];
        let count = 0;
        const prolog = new PrologRunner((on_message: (message: PrologMessage) => void) => {
            const name = ++count;
            return {
                send: ({ query }) => {
                    log.push(`${name}: ${query}`);
                    setTimeout(() => { on_message({ ready: true }); if (query !== 'forever') on_message({ answers: [[query]] }); });
                },
                stop: () => { log.push(`${name} stopped`); },
            };
        });
        return { prolog, log };
    }

    it('keeps the worker for the next models, and stops it when it is idle', async () => {
        vi.useFakeTimers();
        const { prolog, log } = runner();
        for (const query of ['a', 'b']) {
            const run = prolog.run(task(query), 5);
            await vi.advanceTimersByTimeAsync(500);
            expect(await run).toEqual([[query]]);
        }
        expect(log).toEqual(['1: a', '1: b']);
        await vi.advanceTimersByTimeAsync(2000);
        expect(log).toEqual(['1: a', '1: b', '1 stopped']);
        vi.useRealTimers();
    });

    it('does not stop a task because of the one before it', async () => {
        vi.useFakeTimers();
        const { prolog, log } = runner();
        const old = expect(prolog.run(task('forever'), 5)).rejects.toThrow('Terminated');
        const last = expect(prolog.run(task('forever'), 5)).rejects.toThrow('TIMEOUT 5 seconds');
        await old;
        await vi.advanceTimersByTimeAsync(4900);
        expect(log).toEqual(['1: forever', '1 stopped', '2: forever']);
        await vi.advanceTimersByTimeAsync(200);
        await last;
        vi.useRealTimers();
    });

    it('stops a task at the timeout, for another one, or when it is asked to; then it works again', async () => {
        const { prolog, log } = runner();
        await expect(prolog.run(task('forever'), 0.05)).rejects.toThrow('TIMEOUT 0.05 seconds');
        const old = expect(prolog.run(task('forever'), 5)).rejects.toThrow('Terminated');
        expect(await prolog.run(task('b'), 5)).toEqual([['b']]);
        await old;
        const other = expect(prolog.run(task('forever'), 5)).rejects.toThrow('Terminated');
        prolog.stop();
        await other;
        expect(await prolog.run(task('c'), 5)).toEqual([['c']]);
        expect(log).toEqual(['1: forever', '1 stopped', '2: forever', '2 stopped', '3: b', '3: forever', '3 stopped', '4: c']);
        prolog.stop();
    });
});
