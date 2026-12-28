/*
 * JSON, with errors that tell where they are, as those of clingo (see clingo_errors.ts). No Svelte, no DOM.
 */
import { ClingoFailure } from '$lib/core/clingo_errors';

/** An error at a position (an index of the string) of some JSON. */
function json_failure(text: string, position: number, problem: string, hint?: string): ClingoFailure {
    const before = text.slice(0, position).split('\n');
    // the word, or the character, that is there
    const found = [.../^(?:[\w$.+-]+|[^\n]?)/u.exec(text.slice(position))![0]];
    const column = [...before[before.length - 1]].length + 1;
    const got = found.length === 0 ? '' : ` but got \`${found.join('')}\``;
    return new ClingoFailure(`<string>:${before.length}:${column}-${column + Math.max(1, found.length)}: error: ` +
        `${problem.replace(/ GOT$/, got)}${hint ? `\nHint: ${hint}` : ''}`, text, 'the JSON');
}

const NOT_CLOSED = 'the string that starts here is not closed on its line; a quote inside a string is written with `\\` before it.';

/** Where the text is not JSON (of the standard, for JSON.parse), and why; undefined if it is. */
export function find_json_problem(text: string): { position: number, problem: string, hint?: string } | undefined {
    let at = 0;
    const fail = (problem: string, hint?: string, position = at) => { throw { position, problem, hint }; };
    const skip = () => {
        at += /^[ \t\r\n]*/.exec(text.slice(at))![0].length;
        if (/^\/[/*]/.test(text.slice(at, at + 2))) {
            fail('comments are not allowed in this JSON');
        }
    };
    const string = () => {
        const start = at++;
        while (text[at] !== '"') {
            if (at >= text.length || text[at] === '\n') {
                fail('expected the final `"` of a string', NOT_CLOSED, start);
            } else if (text[at] < ' ') {
                fail('there is a control character in a string', 'e.g., a tab is written `\\t`.');
            } else if (text[at] === '\\' && !/^\\(?:["\\/bfnrt]|u[\da-fA-F]{4})/.test(text.slice(at, at + 6))) {
                fail('unknown escape in a string', 'a backslash is written `\\\\`.');
            }
            at += text[at] === '\\' ? 2 : 1;
        }
        at++;
    };
    /** The elements between brackets, separated by commas. */
    const list = (end: string, element: () => void) => {
        at++;
        skip();
        while (text[at] !== end) {
            element();
            skip();
            if (text[at] === ',') {
                const comma = at++;
                skip();
                if (text[at] === end) {
                    fail(`there is a comma before \`${end}\``, 'the last element has no comma after it.', comma);
                }
            } else if (text[at] !== end) {
                fail(`expected \`,\` or \`${end}\` GOT`);
            }
        }
        at++;
    };
    const quoted = () => text[at] === "'" ? 'strings are in double quotes in this JSON.' : undefined;
    const value = () => {
        skip();
        if (text[at] === '{') {
            list('}', () => {
                if (text[at] !== '"') {
                    fail('expected the name of a property in double quotes GOT', quoted());
                }
                string();
                skip();
                if (text[at] !== ':') {
                    fail('expected `:` GOT');
                }
                at++;
                value();
            });
        } else if (text[at] === '[') {
            list(']', value);
        } else if (text[at] === '"') {
            string();
        } else {
            const simple = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.+-])/.exec(text.slice(at, at + 1000));
            if (!simple) {
                fail('expected a value GOT', quoted());
            }
            at += simple![0].length;
        }
    };
    try {
        value();
        skip();
        if (at < text.length) {
            fail('expected the end of the JSON GOT');
        }
        return undefined;
    } catch (error) {
        return error as { position: number, problem: string, hint?: string };
    }
}

/** JSON.parse, with where the error is (in some browsers, its message does not tell it). */
export function parse_json(text: string): any {
    try {
        return JSON.parse(text);
    } catch (error) {
        const found = find_json_problem(text);
        throw found ? json_failure(text, found.position, found.problem, found.hint) : error;
    }
}

// the names of really-relaxed-json
const TOKENS: [RegExp, string][] = [
    [/\bR_CURLY\b/g, '`}`'], [/\bL_CURLY\b/g, '`{`'], [/\bR_SQUARE\b/g, '`]`'], [/\bL_SQUARE\b/g, '`[`'],
    [/\bCOLON\b/g, '`:`'], [/\bCOMMA\b/g, '`,`'], [/\bEOF\b/g, 'the end of the JSON'],
    [/\bvalue\b/g, 'a value'], [/\bobject property name\b/g, 'the name of a property'],
];

/** The innermost bracket that is open at the end of some relaxed JSON. */
function open_bracket(text: string): string | undefined {
    const stack: string[] = [];
    for (const [part] of text.matchAll(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/.*|\/\*[\s\S]*?\*\/|[{}[\]]/g)) {
        if (part === '{' || part === '[') {
            stack.push(part);
        } else if (part === '}' || part === ']') {
            stack.pop();
        }
    }
    return stack.at(-1);
}

/** The error of really-relaxed-json, e.g. "Expected value or R_CURLY at 2:0" (from 0), with where it is. */
export function relaxed_json_failure(error: unknown, text: string): unknown {
    const message = String((error as Error)?.message ?? error);
    const [, expected, line, column] = /^Expected (.*?)(?: but received .*)? at (\d+):(\d+)$/.exec(message) ?? [];
    if (expected === undefined) {
        // "not a float": a number that JavaScript cannot read
        const numbers = [...text.matchAll(/(?<![\w"'.-])-?(?:NaN|Infinity|[\d.]+[eE][+-]?)(?![\w"'.])/g)];
        return /not a float/.test(message) && numbers.length === 1 ? json_failure(text, numbers[0].index, 'expected a number GOT') : error;
    }
    const lines = text.split('\n');
    const position = lines.slice(0, +line).reduce((sum, content) => sum + content.length + 1, 0) + +column;
    const rest = text.slice(position);
    // the library can expect the `}` that it got, if a `[` is not closed
    const open = open_bracket(text.slice(0, position));
    const end = open && (open === '{' ? '}' : ']');
    if (end && end !== rest[0] && (rest.trim() === '' || /^[}\]]/.test(rest))) {
        return json_failure(text, position, `expected \`${end}\` GOT`, `a \`${open}\` is not closed.`);
    }
    let clear = /^[}\]]/.test(rest) ? expected.replace(/ or R_(?:CURLY|SQUARE)$/, '') : expected;
    TOKENS.forEach(([name, meaning]) => { clear = clear.replace(name, meaning); });
    return json_failure(text, position, `expected ${clear} GOT`,
        /^(["'])(?:\\.|(?!\1)[^\\\n])*(?:\n|$)/.test(rest) ? NOT_CLOSED : undefined);
}
