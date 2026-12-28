import {type Completion, CompletionContext, type CompletionResult} from "@codemirror/autocomplete";
import {EditorState} from "@codemirror/state";
import {EditorView} from "@codemirror/view";
import {Base64} from "js-base64";
import {expect, test} from "vitest";
import {asp_completion_source, type CompletionData, scan} from "$lib/asp_completion";
import {asp} from "$lib/asp_language";
import {parse_atoms} from "$lib/core/atoms";

// | is the cursor
function at_cursor(text: string): {doc: string, pos: number} {
    const [before, after] = text.split('|');
    return {doc: before + after, pos: before.length};
}

function ask(text: string, data: CompletionData = {}, {explicit = false, readonly = false} = {}): CompletionResult | null {
    const {doc, pos} = at_cursor(text);
    const state = EditorState.create({doc, extensions: [asp, EditorState.readOnly.of(readonly)]});
    return asp_completion_source(() => data)(new CompletionContext(state, pos, explicit)) as CompletionResult | null;
}

const shown = (...args: Parameters<typeof ask>) => (ask(...args)?.options ?? []).map(({label, detail = ''}) => label + detail).sort();

function accept(text: string, label: string, data: CompletionData = {}): string {
    const result = ask(text, data)!;
    const option = result.options.find(option => option.label === label) as Completion;
    const {doc, pos} = at_cursor(text);
    const view = new EditorView({doc});
    if (typeof option.apply === 'function') {
        option.apply(view, option, result.from, pos);
    } else {
        view.dispatch({changes: {from: result.from, to: pos, insert: option.apply ?? option.label}});
    }
    const res = view.state.doc.toString();
    view.destroy();
    return res;
}

const models = [parse_atoms(['edge(a,b)', 'edge(b,f(c))', 'start', '-closed(a)']), parse_atoms(['edge(a,b,3)'])];

test("the predicates of all models that arrive, with an example", () => {
    expect(shown('reach(X) :- ed|', {models})).toEqual(['closed/1', 'edge/2', 'edge/3', 'reach/1', 'start']);
    expect(ask('ed|', {models})!.options.find(({detail}) => detail === '/2')!.info).toBe('e.g. edge(a,b)');
});

test("an accepted predicate has its arguments, if they are not there", () => {
    expect(accept('reach(X) :- ed|', 'edge', {models: [models[0]]})).toBe('reach(X) :- edge(_,_)');
    expect(accept('reach(X) :- ed|(X,Y).', 'edge', {models: [models[0]]})).toBe('reach(X) :- edge(X,Y).');
    expect(accept('reach(X) :- st|', 'start', {models})).toBe('reach(X) :- start');
});

test("the names of the program, not the one being typed", () => {
    expect(shown('node(X) :- edge(X,f(Y,Z)), not last.\n{in(X,"a,b(")} :- no|')).toEqual(['edge/2', 'in/2', 'last', 'node/1']);
    expect(shown('foo|')).toEqual([]);
    expect(shown('p(1,2;3,4). q(X) :- |', {}, {explicit: true})).toEqual([]);
    expect(shown('p(1,2;3,4). q(X) :- pp|')).toEqual(['p/2', 'q/1']);
});

test("a missing parenthesis does not change the next rules", () => {
    expect(shown('p(a. q(1,2).\nqq|')).toEqual(['q/2']);
});

test("signatures in #show", () => {
    expect(shown('#show ed|', {models})).toEqual(['closed/1', 'edge/2', 'edge/3', 'start/0']);
    expect(accept('#show ed|.', 'edge/2', {models})).toBe('#show edge/2.');
    expect(shown('#show X : ed|', {models: [models[0]]})).toEqual(['closed/1', 'edge/2', 'start']);
    expect([...scan('#show p/3. #const k = 2. #program step(t).').names.predicates.keys()]).toEqual(['p/3']);
});

test("constants and functions in the arguments", () => {
    expect(shown('ok :- edge(X, aa|', {models})).toEqual(['a', 'b', 'c', 'f/1']);
    expect(shown('color(red). ok(X) :- color(X), X != re|')).toEqual(['red']);
    expect(shown('a,red\nb,re|', {models, terms: true})).toEqual(['a', 'b', 'c', 'f/1', 'red']);
});

test("the variables of the same rule, also after the cursor", () => {
    expect(shown('p(Other). q(Node,_) :- edge(No|, Next), Next > 1. r(Last).')).toEqual(['Next', 'Node']);
});

test("directives: statements only where a rule starts", () => {
    expect(shown('a. #|')).toContain('#show');
    expect(shown(':- #|')).toEqual(['#count', '#false', '#inf', '#max', '#min', '#sum', '#sum+', '#sup', '#true']);
    expect(accept(':- #co|', '#count')).toBe(':- #count{}');
});

test("encoded programs that the ingredient decodes, and their @-functions", () => {
    const encoded = (text: string) => `__base64__("${Base64.encode(text)}")`;
    const data = {models: [parse_atoms([encoded('hidden(1,2).'), encoded('#script (lua)\n\nfunction double(x)\n  return x\nend\n\n#end.')])]};
    expect(shown('hi|', {...data, decode: '__base64__'})).toEqual(['hidden/2']);
    expect(shown('p(@|', {...data, decode: '__base64__'})).toContain('@double');
    expect(shown('p(@|', data)).not.toContain('@double');
    expect(shown('hi|', data)).toEqual(['__base64__/1']);
    expect(shown('hi|', {models: [parse_atoms(['__base64__(1)'])], decode: '__base64__'})).toEqual([]);
});

test("the functions that are always there", () => {
    const functions = shown('p(@|');
    expect(functions).toEqual(expect.arrayContaining(['@string_upper', '@string_concat', '@expr', '@exprf']));
    expect(functions.filter(name => name.includes('__'))).toEqual([]);     // not those that the library has for itself
});

test("nothing in comments, strings, scripts, numbers and editors that are only read", () => {
    for (const text of ['% ed|', '%* a\ned| *%', 'p("ed|', 'p("ed|").', '#script (lua)\ned|\n#end.', 'p(12|']) {
        expect(shown(text, {models}), text).toEqual([]);
    }
    expect(shown('ed|', {models}, {readonly: true})).toEqual([]);
});

test("nothing after one letter, in a word, or when the word is complete", () => {
    expect(shown('e|', {models})).toEqual([]);
    expect(shown('e|', {models}, {explicit: true})).toHaveLength(4);
    expect(shown('ed|ge', {models})).toEqual([]);
    expect(shown('start|', {models})).toEqual([]);
    expect(shown('edge|', {models})).toHaveLength(4);
});

test("models with errors, and the text of any program, are not a problem", () => {
    expect(shown('ab|', {models: [[{str: 'an error'}]]})).toEqual([]);
    for (const text of ['))). ab|', '§\n((ab|', ',;(. a..b ab|', '#show. ab|']) {
        expect(() => ask(text, {models})).not.toThrow();
    }
});

test("large inputs", () => {
    const many = [parse_atoms(Array.from({length: 20000}, (_, index) => `edge(n${index},${index})`))];
    const start = performance.now();
    expect(shown('ed|', {models: many})).toEqual(['edge/2']);
    expect(shown('p(nn|', {models: many})).toHaveLength(1000);
    expect(performance.now() - start).toBeLessThan(1000);
});
