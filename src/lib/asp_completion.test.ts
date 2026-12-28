import {type Completion, CompletionContext, type CompletionResult} from "@codemirror/autocomplete";
import {EditorState} from "@codemirror/state";
import {EditorView} from "@codemirror/view";
import {Base64} from "js-base64";
import {describe, expect, test} from "vitest";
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

describe("templates", () => {
    // the core templates are loaded by the first program that applies one
    const ready = () => ask_later('__apply_template__("|")');
    async function ask_later(text: string, data: CompletionData = {}, options = {}) {
        return await ask(text, data, options);
    }
    const labels = (result: CompletionResult | null) => (result?.options ?? []).map(({label, detail = ''}) => label + detail);
    const CLOSURE = '__apply_template__("@dumbo/transitive closure", (relation,link), (closure,reach)).';

    test("the names with a meaning, where a rule starts", () => {
        expect(shown('\n__|')).toEqual(['__apply_template__', '__template__', '__theory__']);
        expect(shown('templ|')).toEqual(['__apply_template__', '__template__']);
        expect(shown('te|')).toEqual([]);
        expect(shown('{ __|')).toEqual([]);
        expect(shown(':- __|')).toEqual([]);
        expect(shown('__template__("t").\n__|')).toEqual(['__apply_template__', '__doc__', '__end__', '__input__', '__output__', '__shared_costs__',
            '__theory__', '__variable__']);
        expect(shown('__template__("t"). p :- q. __end__.\n__|')).toContain('__template__');
        expect(accept('__te|', '__template__')).toBe('__template__("name").\n\n__end__.');
        expect(accept('__template__("t"). __e|', '__end__')).toBe('__template__("t"). __end__.');
        expect(accept('__ap|', '__apply_template__')).toBe('__apply_template__("").');
        expect(shown('#show __ap|', {}).filter(name => name.includes('apply'))).toEqual([]);
        expect(shown('__input__(n,value). __in|')).toEqual(['__apply_template__', '__input__/2', '__template__', '__theory__']);     // of MiniZinc
    });

    test("their names, with the predicates to connect", async () => {
        await ready();
        const result = ask('__apply_template__("@dumbo/trans|")')!;
        expect(result.from).toBe(20);
        expect(result.options.length).toBeGreaterThan(250);
        expect(result.options.find(({label}) => label === '@dumbo/transitive closure')!.info).toContain('relation/2, closure/2');
        for (const end of ['")', '").', '"', '']) {
            expect(accept(`__apply_template__("@dumbo/trans|${end}`, '@dumbo/transitive closure'), end)
                .toBe('__apply_template__("@dumbo/transitive closure", (relation, relation), (closure, closure)).');
        }
        expect(accept('__apply_template__("|", (relation,link)).\na.', '@dumbo/transitive closure')).toBe('__apply_template__("@dumbo/transitive closure", (relation,link)).\na.');
        expect(ask('p("|")', {}, {explicit: true})).toBeNull();
        expect(ask('% __apply_template__("@d|')).toBeNull();
    });

    test("those of the program, and of the programs that arrive", async () => {
        await ready();
        const own = '__template__("mine"). __doc__("It copies."). __input__(from(X), "a set"). to(X) :- from(X), __local(X). __end__.\n';
        expect(ask(`${own}__apply_template__("mi|")`)!.options[0]).toMatchObject({label: 'mine', info: 'It copies.\n\nfrom/1, to/1'});
        const data = {models: [parse_atoms([`__base64__("${Base64.encode(own)}")`])], decode: '__base64__'};
        expect(accept('__apply_template__("mi|")', 'mine', data)).toBe('__apply_template__("mine", (from, from), (to, to)).');
        expect(shown(`${own}__apply_template__("mine",(to,copy)).\nok :- co|`)).toEqual(expect.arrayContaining(['copy/1', 'from/1']));
    });

    test("the predicates in the pairs: of the template, and then of the program", async () => {
        await ready();
        const text = (pairs: string) => `link(a,b). node(a).\n__apply_template__("@dumbo/transitive closure", ${pairs}).`;
        expect(labels(ask(text('(re|)')))).toEqual(['relation/2', 'closure/2']);
        expect(labels(ask(text('(|)'), {}, {explicit: true}))).toEqual(['relation/2', 'closure/2']);
        expect(labels(ask(text('(relation,link), (cl|)')))).toEqual(['closure/2']);
        const yours = ask(text('(relation,li|)'))!.options;
        expect(yours.map(({label}) => label)).toEqual(expect.arrayContaining(['link', 'node']));
        expect(yours.find(({label}) => label === 'link')!.boost).toBeGreaterThan(yours.find(({label}) => label === 'node')!.boost!);
        expect(ask(text('(relation, |)'), {}, {explicit: true})!.options.map(({label}) => label)).toContain('link');
        expect(accept(text('(relation,li|)'), 'link')).toBe(text('(relation,link)'));
        expect(accept(text('(re|)'), 'relation')).toBe(text('(relation, )'));
    });

    test("the predicates that they define are known below", async () => {
        await ready();
        expect(shown(`${CLOSURE}\nok :- re|`)).toEqual(['link/2', 'ok', 'reach/2']);
        const data = {models: [parse_atoms([`__base64__("${Base64.encode(CLOSURE)}")`])], decode: '__base64__'};
        expect(labels(await ask_later('ok :- re|', data))).toEqual(expect.arrayContaining(['link/2', 'reach/2']));
        expect(shown(`${CLOSURE}\n#show re|`)).toEqual(['link/2', 'reach/2']);
    });
});

test("constraints of theories", () => {
    expect(shown('&|')).toEqual(expect.arrayContaining(['&diff', '&sum', '&dom', '&minimize']));
    expect(shown('late :- &di|')).toContain('&diff');
    expect(accept('&su|', '&sum')).toBe('&sum{ x; y } <= 0');
    expect(accept('&su| { x } <= 3.', '&sum')).toBe('&sum { x } <= 3.');
    expect(shown('p(X & |', {}, {explicit: true})).toEqual([]);
    expect(shown('p(X) :- q(X &|')).toEqual([]);
    expect(shown('__theory__(cl|)')).toEqual(['clingcon clingcon', 'dl clingo-dl', 'lpx clingo-lpx']);
});
