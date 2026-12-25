import { describe, expect, it } from 'vitest';
import { ClingoFailure, explain, explained, sources_of } from './clingo_errors';

const own = (text: string) => [{ index: 0, name: '', text }];
const INPUT = 'n(1).\nn(2).\n';

/** The message for `rules` after an input of two lines. */
const message = (rules: string, error: string) => explain(error, INPUT + rules, own(rules));

describe('places', () => {
    it('lines are those of the ingredient', () => {
        const { message: text, places } = message('{a; b}.\nc :- 1 = #sum{0.5: a}.', '*** ERROR: (clingo): <string>:4:6-7: error: mixed');
        expect(text).toBe('Line 2, column 6:\n    c :- 1 = #sum{0.5: a}.\n         ^\nerror: mixed');
        expect(places).toEqual([{ index: 0, name: '', text: '{a; b}.\nc :- 1 = #sum{0.5: a}.', line: 2, column: 6, end_column: 7 }]);
    });

    it('of the ingredients above, or of the input', () => {
        const recipe = [
            { operation: 'Encode', options: { content: 'x.\ny :- z(X).', predicate: '__base64__' } },
            { operation: 'Search Models', options: { rules: 'w.', number: 1 } },
        ];
        const sources = sources_of(recipe, 1, 'n(1).\n\nn(2).');
        const program = 'n(1).\nn(2).\nx.\ny :- z(X).\nw.';
        expect(explain('<string>:4:6-10: info: undefined', program, sources).message)
            .toBe('#1. Encode, line 2, column 6:\n    y :- z(X).\n         ^^^^\ninfo: undefined');
        expect(explain('<string>:2:1-2: error: x', program, sources).message).toMatch(/^The input, line 3, column 1:\n {4}n\(2\)\./);
        expect(explain('<string>:2:1-2: error: x', program, sources).places[0].index).toBeUndefined();
        expect(explain('<string>:5:1-2: error: x', program, sources).message).toMatch(/^Line 1, column 1:/);
    });

    it('of a line that is changed or twice are not guessed', () => {
        const { message: text, places } = explain('<string>:2:1-2: error: x', 'a(1).\nb(3).', own('b({{X}}).\nc.'));
        expect(text).toBe('In the program, with the atoms from above:\n    b(3).\n    ^\nerror: x');
        expect(places).toEqual([]);
        expect(explain('<string>:2:1-2: error: x', 'bcd.\nx.\nbcd.', own('bcd.  bcd.')).places).toEqual([]);
    });

    it('of a query in a text', () => {
        const { message: text } = explain('<string>:3:7-8: error: x', 'n(1).\n#show.\n#show X : n(X)', own('# Title\n\nHello {{ #show X : n(X) }}'));
        expect(text).toBe('Line 3, column 16:\n    Hello {{ #show X : n(X) }}\n                   ^\nerror: x');
    });

    it('of what ends too early', () => {
        const { message: text, places } = explain("<string>:5:1-2: error: expected one of <term> but got <eof>", 'n(1).\n#show.\n#show X : n(X,\n\n', own('Hello {{ #show X : n(X, }}'));
        expect(places).toMatchObject([{ line: 1, column: 24 }]);
        expect(text).toMatch(/\nerror: expected a term but got the end of the program$/);
    });

    it('of the first line, after something else; a name in the line is not a text', () => {
        expect(explain('<string>:1:8-9: error: x', 'n(1). a :- b.\nc.', own('a :- b.\nc.')).message).toMatch(/^Line 1, column 2:/);
        expect(explain('<string>:1:6-7: error: x', 'a(1) n(2).', own('n')).places).toEqual([]);
    });

    it('of the second model of the input', () => {
        const sources = [{ name: 'the input', text: 'a.\nb.\n§\nc.\nb c.' }];
        expect(explain('<string>:3:3-4: error: x', '\nc.\nb c.', sources).places).toMatchObject([{ line: 5, column: 3 }]);
    });

    it('of characters that are two for JavaScript', () => {
        expect(message('p("😀") q.', '<string>:3:8-9: error: expected one of \':-\' \'.\' but got <identifier>').message)
            .toContain("    p(\"😀\") q.\n           ^\nerror: expected one of ':-' '.' but got `q`");
    });

    it('long lines are cut', () => {
        const { message: text } = message(`${'a(1). '.repeat(100)}b c.`, '<string>:3:603-604: error: x');
        const [, line, mark] = text.split('\n');
        expect(line.length).toBeLessThan(130);
        expect(line[mark.indexOf('^')]).toBe('c');
    });
});

describe('hints', () => {
    const got = (what: string) => `error: expected one of ':-' '.' but got ${what}\n*** ERROR: (clingo): parsing failed`;

    it('a missing dot in the line above', () => {
        const { message: text, places } = message('p(1)  % one\n\nq(2).', `<string>:5:1-2: ${got('<identifier>')}`);
        expect(text).toBe('Line 3, column 1:\n    q(2).\n    ^\nerror: expected one of \':-\' \'.\' but got `q`\nHint: is the final `.` missing in line 1?');
        expect(places).toMatchObject([{ line: 1 }]);
    });
    it('a missing dot at the end', () => {
        expect(message('p(1).\nq(2)', `<string>:4:5-6: ${got('<eof>')}`).message)
            .toMatch(/^Line 2, column 5:.*but got the end of the program\nHint: is the final `\.` missing\?$/s);
        expect(message('p(1).\nq(2)\n', `<string>:5:1-2: ${got('<eof>')}`).message).toContain('missing in line 2?');
    });
    it('not if the line above is complete', () => {
        expect(message('p(1).\n) q.', `<string>:4:1-2: ${got("')'")}`).message).not.toContain('Hint');
    });
    it('common mistakes', () => {
        expect(message('Node(1).', "<string>:3:5-6: error: expected one of <relation> but got '('").message).toContain('Hint: `Node` is a variable');
        expect(message('a := b.', "<string>:3:4-5: error: expected one of #true #false <term> but got '='").message).toContain('with `:-`');
        const { message: unsafe } = message('a :- not p(_).', '<string>:3:1-15: error: unsafe variables in:\n  a :- not p(__A_0).\nnote: the following variables are unsafe:\n  __A_0\n*** ERROR: (clingo): rewriting failed');
        expect(unsafe).toContain('not p(_).\nnote');
        expect(unsafe).not.toContain('failed');
    });
    it('messages without a position are kept', () => {
        expect(explain('*** ERROR: (clingo): parsing failed', 'a').message).toBe('parsing failed');
        expect(explain('Terminated', 'a').message).toBe('Terminated');
    });
});

describe('Lua', () => {
    const LIBRARY = '#script (lua)\nfunction lib(x) return x end\nfunction other(x)\n return x end\n#end.\n';
    const RULES = 'q.\n#script (lua)\nfunction f(x)\n  return nil + 1\nend\n#end.\np(@f(1)).';

    it('lines are those of the ingredient', () => {
        const error = "*** ERROR: (clingo): error calling f: <lua>:3: attempt to perform arithmetic on a nil value\n*** Info : (clingo): stack traceback:\n*** Info : (clingo): \t<lua>:3: in function 'f'";
        const { message: text } = explain(error, LIBRARY + RULES, own(RULES));
        expect(text).toMatch(/^Line 4, column 3:\n {4}return nil \+ 1\n {4}\^{14}\nerror calling f: attempt to perform arithmetic on a nil value\nstack traceback:/);
    });
    it('are not guessed', () => {
        expect(explain("*** ERROR: (clingo): parsing lua script failed: <lua>:2: unexpected symbol near 'zz'", LIBRARY + RULES, own(RULES)).places).toEqual([]);
    });
});

it('an error is explained once', () => {
    const error = new ClingoFailure('<string>:1:1-2: error: x', 'a b.');
    explained(error, () => own('a b.'));
    const { message: text } = error;
    explained(error, () => []);
    expect(error.message).toBe(text);
    expect(explained('text', () => [])).toBe('text');
});
