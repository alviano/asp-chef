import {expect, test} from "vitest";
import {StringStream} from "@codemirror/language";
import {asp_parser} from "$lib/asp_language";

function tokens(text: string): string[] {
    const state = asp_parser.startState(), res: string[] = [];
    for (const line of text.split('\n')) {
        const stream = new StringStream(line, 4, 4);
        while (!stream.eol()) {
            stream.start = stream.pos;
            const kind = asp_parser.token(stream, state);
            expect(stream.pos).toBeGreaterThan(stream.start);
            if (kind) {
                res.push(`${kind} ${stream.current()}`);
            }
        }
    }
    return res;
}

test("a rule", () => {
    expect(tokens('{assign(X,red)} :- node(X), not f(_, 1..3). % why')).toEqual([
        'name assign', 'variable X', 'name node', 'variable X', 'directive not', 'name f', 'variable _', 'number 1', 'number 3', 'comment % why',
    ]);
});

test("strings, directives and @-terms", () => {
    expect(tokens('#show p("% \\" no", @f(notX)) : nothing.')).toEqual([
        'directive #show', 'name p', 'string "% \\" no"', 'name @f', 'name nothing',
    ]);
});

test("comments and scripts of many lines", () => {
    expect(tokens('a. %* b.\nc. *% d.')).toEqual(['name a', 'comment %*', 'comment  b.', 'comment c. *%', 'name d']);
    expect(tokens('#script (lua)\nfunction f() end\n#end.\na.')).toEqual(['directive #script', 'directive #end', 'name a']);
});

test("a missing parenthesis changes only its rule", () => {
    expect(tokens('p(a. b.\n§\nq(1')).toEqual(['name p', 'name b', 'separator §', 'name q', 'number 1']);
});
