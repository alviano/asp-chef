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
        // after the variables, not between the lines of clingo
        expect(unsafe).toMatch(/are unsafe:\n +_\nHint: each variable [^\n]*$/);
    });

    /** The hint for a line, where clingo stops at `column` (from-to) with this problem: line 3 of the program. */
    function hint_of(line: string, column: string, problem: string, above = '') {
        const text = message(above + line, `<string>:${3 + above.split('\n').length - 1}:${column}: error: expected one of ${problem}`).message;
        return /\nHint: (.*)$/.exec(text)?.[1];
    }

    // what clingo 6 says, and the beginning of the hint
    const BODY_OR_WEIGHT = "'&' '{' #true #false <aggregate-function> <term> but got '.'";
    const CONDITIONS = 'conditions are not written in parentheses: separate them with commas, and for "or" write one rule per case.';
    const AGGREGATE = 'an aggregate is not a term: give its value to a variable, `M = #count { ... }, N = M+1`.';
    const REMAINDER = 'the remainder is `X \\ 2`, with one backslash; the integer division is `X / 2`.';
    const RULE = 'a rule is `head :- a, b.`: the commas mean "and"; for "or" write one rule per case.';
    it.each([
        [':~ d(X). [X@1,X].', '17-18', BODY_OR_WEIGHT, 'nothing follows the `]` of a weak constraint: remove the final `.`.'],
        ['#heuristic d(X). [X@1,level].', '29-30', BODY_OR_WEIGHT, 'nothing follows the `]` of `#heuristic`: remove the final `.`.'],
        [':~ d(X) [X@1,X].', '9-10', "',' ';' '.' but got '['", 'the body ends with a period, before the brackets: `:~ d(X). [X@1,X]`.'],
        ['e(X) :- d(X), (X = 1 ; X = 3).', '18-19', "')' ';' ',' but got '='", CONDITIONS],
        ['e(X) :- d(X), (d(X) ; d(X+1)).', '30-31', "<relation> but got '.'", CONDITIONS],
        ['e(X) :- d(X), not (d(X+1), d(X+2)).', '35-36', "<relation> but got '.'", CONDITIONS],
        ['a(X) :- b(Y = X+1), d(X).', '13-14', "')' ',' ';' but got '='", 'a comparison cannot be an argument: write it on its own in the body.'],
        ['e(N) :- N = 1 + #count { X : d(X) }.', '17-23', '<term> but got #count', AGGREGATE],
        [':- #count { X : d(X) } != #count { X : e(X) }.', '27-33', '<term> but got #count', AGGREGATE],
        ['e(X) :- d(X), X \\\\ 2 = 0.', '18-19', "<term> but got '\\'", REMAINDER],
        ['e(X) :- d(X), X mod 2 = 0.', '17-20', '<relation> but got <identifier>', REMAINDER],
        ['e(X) :- d(X), X // 2 = 0.', '18-19', "<term> but got '/'", REMAINDER],
        ['e(X) :- d(X) and X > 1.', '14-17', "',' ';' '.' but got <identifier>", RULE],
        ['e(X) :- d(X) or e(X).', '14-16', "',' ';' '.' but got <identifier>", RULE],
        ['d(X) -> e(X).', '7-8', "<term> but got '>'", RULE],
        ['e(X,Y) :- d(X), d(Y), X =< Y.', '26-27', "<term> but got '<'", 'it is written `<=` (and `>=`).'],
        ['e(X,Y) :- d(X), d(Y), X => Y.', '26-27', "<term> but got '>'", 'it is written `<=` (and `>=`).'],
        ['d(X) => e(X).', '7-8', "<term> but got '>'", RULE],
    ])('%s', (line, column, problem, expected) => {
        expect(hint_of(line, column, problem)).toBe(expected);
    });

    it('the point of a decimal does not end a rule', () => {
        expect(hint_of('e(X) :- d(X), X > 1.5, (X = 2.5 ; X = 3).', '27-28', "')' ';' ',' but got '='")).toBe(CONDITIONS);
    });

    it('syntax that is right has no hint, if the error is after it', () => {
        const problem = "',' ';' '.' but got <identifier>";
        expect(hint_of('e(X,Y) :- d(X), d(Y), (X,Y) = (1,2) f.', '37-38', problem)).toBeUndefined();
        expect(hint_of('e(X) :- d(X), not order(X) f.', '28-29', problem)).toBeUndefined();
        expect(hint_of(':- #count { X : d(X) } > 4 f.', '28-29', problem)).toBeUndefined();
    });

    it('syntax is not looked for in strings and comments, or in other rules', () => {
        expect(hint_of('a :- b("x // y and [1].") f.', '27-28', "',' ';' '.' but got <identifier>")).toBeUndefined();
        expect(hint_of('a :- b("(", 1) = f g.', '20-21', "',' ';' '.' but got <identifier>")).toBeUndefined();
        expect(hint_of('a :- %* ( *% b, X = 1 f.', '23-24', "',' ';' '.' but got <identifier>")).toBeUndefined();
        expect(hint_of('a :- X = 1..3, b. :- c f.', '24-25', "',' ';' '.' but got <identifier>")).toBeUndefined();
        expect(hint_of('a ; b or c.', '7-9', "':-' '.' ';' but got <identifier>")).toBeUndefined();      // maybe a disjunction
        expect(hint_of('e :- d(X), (X,1).', '17-18', "<relation> but got '.'")).toBeUndefined();        // a tuple
        expect(hint_of('a(X) :- b(X, X > c(1).', '16-17', "')' ',' ';' but got '>'")).toBeUndefined();   // a `)` is missing
    });

    it('the rule can start in a line above', () => {
        const above = 'e(X) :- d(X), % (\n';
        expect(hint_of('  (X = 1 ; X = 3).', '6-7', "')' ';' ',' but got '='", above)).toBe(CONDITIONS);
        // the hint for a `.` that is missing comes first
        expect(hint_of('and X > 1.', '1-4', "',' ';' '.' but got <identifier>", 'e(X) :- d(X)\n')).toBe('is the final `.` missing in line 1?');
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
    it('a value that is not a term is an error of the function', () => {
        const error = (value: string, name = 'f') =>
            `*** ERROR: (clingo): error calling ${name}: cannot convert to value (got ${value})\n*** Info : (clingo): stack traceback:\n*** Info : (clingo): \t[C]: in ?`;
        const { message: text, places } = explain(error('nil'), LIBRARY + RULES, own(RULES));
        expect(text).toMatch(/^Line 3, column 1:\n {4}function f\(x\)\n {4}\^{13}\nerror calling f: cannot convert to value \(got nil\)\nstack traceback:\n[^]*\nHint: .*`return` missing\?$/);
        expect(places).toMatchObject([{ line: 3, column: 1 }]);
        expect(explain(error('boolean'), LIBRARY + RULES, own(RULES)).message).toContain('`clingo.Function("true")`');
        expect(explain(error('nan'), LIBRARY + RULES, own(RULES)).message).toContain('Hint: the result is not a number');
        // functions that the user did not write, or defined twice
        for (const text of [explain(error('nil', 'other'), LIBRARY + RULES, own(RULES)), explain(error('nil'), RULES + RULES, own(RULES + RULES))]) {
            expect(text.places).toEqual([]);
            expect(text.message).toMatch(/^error calling/);
            expect(text.message).not.toContain('Hint');
        }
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
