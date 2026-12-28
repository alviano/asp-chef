import { describe, expect, it } from 'vitest';
import { explained, type Source } from '$lib/core/clingo_errors';
import { parse_relaxed_json } from '$lib/core/helpers';
import { find_json_problem, parse_json } from '$lib/core/json_errors';

/** The message of an error, as shown to the user. */
async function message(run: () => unknown, sources: Source[] = []) {
    try {
        await run();
    } catch (error) {
        return explained(error as Error, () => sources).message;
    }
    return 'no error';
}

describe('JSON.parse with places', () => {
    it.each([
        ['{"a": [1, 2}', 'Line 1, column 12', 'expected `,` or `]` but got `}`'],
        ['{"a": 1\n "b": 2}', 'Line 2, column 2', 'expected `,` or `}` but got `"`'],
        ['{"a" 1}', 'Line 1, column 6', 'expected `:` but got `1`'],
        ['{a: 1}', 'Line 1, column 2', 'expected the name of a property in double quotes but got `a`'],
        ["{'a': 1}", 'Line 1, column 2', 'strings are in double quotes'],
        ['{"a": tru}', 'Line 1, column 7', 'expected a value but got `tru`'],
        ['[1,]', 'Line 1, column 3', 'there is a comma before `]`'],
        ['["é😀" 1]', 'Line 1, column 7', 'expected `,` or `]` but got `1`'],     // columns are characters
        ['["a\n"]', 'Line 1, column 2', 'the string that starts here is not closed'],
        ['["C:\\q"]', 'Line 1, column 5', 'a backslash is written `\\\\`'],
        ['[1] // x', 'Line 1, column 5', 'comments are not allowed'],
        ['[1] 2', 'Line 1, column 5', 'expected the end of the JSON but got `2`'],
        ['[1', 'Line 1, column 3', 'expected `,` or `]`'],
        ['[01]', 'Line 1, column 2', 'expected a value but got `01`'],
    ])('%s', async (text, place, problem) => {
        const shown = await message(() => parse_json(text));
        expect(shown).toContain(place.replace('Line', 'In the JSON, line'));
        expect(shown).toContain(problem);
    });

    it('agrees with JSON.parse', () => {
        expect(parse_json('{"a": [1, -2.5e3, null, "\\u00e9\\n"]}')).toEqual({ a: [1, -2500, null, 'é\n'] });
        let seed = 7;
        const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
        const text = '{"a": [1, -2.5e3, true, {"b": "x\\n\\u00e9"}], "c": {}, "d": [], "e": null, "f": 0.1}';
        const parts = [...'{}[],:"\\ 01-+.e\n\'tx/', '\t'];
        for (let i = 0; i < 5000; i++) {
            const at = random(text.length);
            const changed = text.slice(0, at) + (random(3) ? parts[random(parts.length)] : '') + text.slice(at + random(2));
            let valid = true;
            try { JSON.parse(changed); } catch { valid = false; }
            expect(`${changed} ${find_json_problem(changed) === undefined}`).toBe(`${changed} ${valid}`);
        }
    });
});

describe('relaxed JSON with places', () => {
    it.each([
        ['{\n  type: "bar",\n  data: [1, 2\n}', 'line 4, column 1', 'expected `]` but got `}`\nHint: a `[` is not closed.'],
        ['{a: [{b: 1}, "["]', 'line 1, column 18', 'expected `}`\nHint: a `{` is not closed.'],
        ['{a: }', 'line 1, column 5', 'expected a value but got `}`'],
        ['{\n a: "x\n}', 'line 2, column 5', 'the string that starts here is not closed'],
        ["{a: 'it's'}", 'line 1, column 10', 'expected `:` but got `\'`'],
        ['{a: 1}}', 'line 1, column 7', 'expected the end of the JSON but got `}`'],
        ['{a: 1,\n b: NaN}', 'line 2, column 5', 'expected a number but got `NaN`'],
        ['', 'line 1, column 1', 'expected a value'],
    ])('%s', async (text, place, problem) => {
        const shown = await message(() => parse_relaxed_json(text));
        expect(shown).toContain(`In the JSON, ${place}`);
        expect(shown).toContain(problem);
        expect(shown).not.toMatch(/CURLY|SQUARE|<string>/);
    });

    it('what is relaxed is still accepted', async () => {
        expect(await parse_relaxed_json("// c\n{a: 1, b: 'x' c: [1 2,], }")).toEqual({ a: 1, b: 'x', c: [1, 2] });
    });

    const encode = (text: string): Source[] => [{ index: 0, name: '#1. Encode', text }, { index: 1, name: '#2. Encode', text: '{\n  other: {{= 1 }}\n}' }];

    it('the place is in the ingredient with the text', async () => {
        expect(await message(() => parse_relaxed_json('{\n  a: [1\n}'), encode('{\n  a: [1\n}'))).toMatch(/^#1\. Encode, line 3, column 1:\n {4}\}\n {4}\^\n/);
    });

    it('also with queries, that change the lines', async () => {
        const template = '{\n  type: "bar",\n  data: [\n    {{= X : p(X) }}\n  ],\n  options: {\n    x: }\n}';
        const expanded = template.replace(/\{\{.*\}\}/, '1,\n2,\n3');
        expect(await message(() => parse_relaxed_json(expanded), encode(template))).toMatch(/^#1\. Encode, line 7, column 8:/);
        // what a query wrote is in no source: no line, which would be another one there
        const wrong = template.replace(/\{\{.*\}\}/, '1,\n{b: ]},\n3').replace('x: }', 'x: 1}');
        expect(await message(() => parse_relaxed_json(wrong), encode(template))).toMatch(/^In the JSON, after its queries:\n {4}\{b: \]\},\n/);
    });
});
