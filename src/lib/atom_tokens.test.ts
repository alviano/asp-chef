import {expect, test} from "vitest";
import {tokens_of} from "$lib/atom_tokens";

const kinds = (text: string) => tokens_of(text).filter(token => token.kind !== 'plain').map(({kind, text}) => `${kind} ${text}`);

test("the text does not change", () => {
    for (const text of ['a', '-p(1,"x(\\"2\\")",f(b,-3))', '__base64__("IyBJ==")', 'p((1,2),#inf)', '"open', 'Error: not (found) ß', 'p(X\'s,aB_1)', '']) {
        expect(tokens_of(text).map(token => token.text).join('')).toBe(text);
    }
});

test("names, constants, numbers and strings", () => {
    expect(kinds('edge(a,f(b,-12),"c(1)")')).toEqual(['name edge', 'constant a', 'name f', 'constant b', 'number 12', 'string "c(1)"']);
    expect(kinds('p((a,1),c)')).toEqual(['name p', 'constant a', 'number 1', 'constant c']);
    expect(kinds('ready')).toEqual(['name ready']);
    expect(kinds('__graph__(node_1)')).toEqual(['name __graph__', 'constant node_1']);
});
