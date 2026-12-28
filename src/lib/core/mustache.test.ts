// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Base64 } from 'js-base64';
import { node_clingo_run } from '$lib/node/runner';
import { ClingoCalls } from './clingo';
import { parse_atoms } from './atoms';
import { expand_mustache_queries } from './mustache';

let clingo: ClingoCalls;
beforeAll(async () => { clingo = new ClingoCalls(await node_clingo_run()); }, 60000);

async function expand(message: string, atoms: string[] = [], multistage = false) {
    const notify = vi.fn();
    const res = await expand_mustache_queries(clingo, notify, parse_atoms(atoms), message, 1, multistage);
    expect(notify).not.toHaveBeenCalled();
    return res;
}

/** The result, and the warnings. */
async function expand_with_warnings(message: string, atoms: string[] = []) {
    const warnings: string[] = [];
    return [await expand_mustache_queries(clingo, warning => warnings.push(warning), parse_atoms(atoms), message, 1), warnings];
}

describe('f-strings', () => {
    it.each([['${X}% done', '50% done'], ['${X}%% done', '50% done'], ['100%, %d and ${X:%03d}', '100%, %d and 050']])('%s', async (text, expected) => {
        expect(await expand(`{{= {{f"${text}"}} : x(X) }}`, ['x(50)'])).toBe(expected);
    });
});

describe('json', () => {
    const json = (value: unknown, path: string, more = '') =>
        expand(`{{= json(B, "${path}"${more}) : b(B) }}`, [`b("${Base64.encode(JSON.stringify(value))}")`]);

    it('gives all the matches, and the elements of arrays', async () => {
        const data = { items: [{ n: 1 }, { n: 2 }], list: [3, 4] };
        expect(await json(data, '$.items[*].n')).toBe('1\n2');
        expect(await json(data, '$.list')).toBe('3\n4');
        expect(await json(data, '$.items[0]')).toBe('{"n":1}');
        expect(await json(data, '$.missing')).toBe('');
    });

    it('gives valid facts', async () => {
        const facts = await json(['Upper', 'lower', 'two words', 'f(1)', 5, 1.5, 'a "b" \\'], '$', ', p');
        expect(facts.split('\n')).toEqual(['p("Upper").', 'p(lower).', 'p("two words").', 'p(f(1)).', 'p(5).', 'p(1.5).', 'p("a \\"b\\" \\\\").']);
        expect((await clingo.search_models(facts, 1, true))[0]).toHaveLength(7);
    });
});

describe('where queries end', () => {
    it.each([
        ['a string', '{{ #show ("a}}b",). }}', 'a}}b'],
        ['a string of a body', '{{= X : X = "a}}b" }}', 'a}}b'],
        ['a string with {{', '{{= "{{ $json.Valuta }}" }}', '{{ $json.Valuta }}'],
        ['a set', '{{= X : X = #count{Y : p(Y)}}}', '2'],
        ['a comment', '{{ % it"s {\n #show X : p(X), X > 1. }}', '2'],
        ['a comment on the same line', '{{ #show X : p(X), X > 1. % }}!', '2!'],
        ['a block comment', '{{ %* }} "{ *% #show X : p(X), X > 1. }}', '2'],
        ['a script', '{{ #script (lua) function f() local t = {{1}} return t[1][1] end #end. #show @f(). }}', '1'],
        ['colons in strings', '{{= "a:b" : p(1) }}', 'a:b'],
        ["apostrophes in names", "{{= X' : p(X') , X' > 1 }}", '2'],
        ['nothing', 'a{{}}b }} c', 'ab }} c'],
    ])('%s', async (_name, text, expected) => {
        expect(await expand(text, ['p(1)', 'p(2)'])).toBe(expected);
    });

    it.each([
        ['a {{ b', /<string>:1:3-5: error: this query is not closed/],
        ['a\n {{= X : p(X) }', /<string>:2:2-4: error: this query is not closed/],
        ['{{= {{f"${X"}} : p(X) }}', /a variable must be/],
    ])('tells what is wrong in %s', async (text, message) => {
        await expect(expand(text, ['p(1)'])).rejects.toThrow(message);
    });

    it('takes little time on many queries that are not closed', async () => {
        await expect(expand('{{f"{{= {'.repeat(200))).rejects.toThrow('not closed');
    });
});

describe('queries in queries', () => {
    const P = ['p(1)', 'p(2)'];

    it.each([
        '{{ #show "{{= X : p(X) }}" : #true. }}',
        '{{ #show "{{= "ok" : #true }}" : #true. }}',
        '{{= "{{= "ok" : #true }}" : #true }}',
        '{{= {{= X : p(X) }} : #true }}',
        '{{= Y : Y = {{= X : p(X) }} }}',
        '{{ {{ #show X : p(X). }} }}',
        '{{+ {{= X : p(X) }} }}',
    ])('are an error if not in {{f"..."}}: %s', async (text) => {
        await expect(expand(text, P, true)).rejects.toThrow('a query cannot be directly inside another query');
    });

    it.each([
        ['a query', '{{= {{f"${X}: {{= Y : p(Y), Y != ${X} }}"}} : p(X) }}', '1: {{= Y : p(Y), Y != 1 }}\n2: {{= Y : p(Y), Y != 2 }}', '1: 2\n2: 1'],
        ['a string before }}', '{{= {{f"${X}{{= "b"}}"}} : p(X) }}', '1{{= "b"}}\n2{{= "b"}}', '1b\n2b'],
        ['}} in a string', '{{= {{f"{{= "}}${X}" }}"}} : p(X) }}', '{{= "}}1" }}\n{{= "}}2" }}', '}}1\n}}2'],
        ['{{"..."}}', '{{= {{f"{{= {{"a "${X}""}} }}"}} : p(X) }}', '{{= {{"a "1""}} }}\n{{= {{"a "2""}} }}', 'a "1"\na "2"'],
        ['{{f"..."}} with a format', '{{= {{f"${X}{{= {{f"<${Y:%03d}>"}} : p(Y), Y != ${X} }}"}} : p(X), X = 1 }}', null, '1<002>'],
        ['{{f"..."}} alone', '{{= {{f"${X} {{f"100% "B" ${1+1:%02d}"}}"}} : p(X), X = 1 }}', '1 {{f"100% "B" ${1+1:%02d}"}}', '1 100% "B" 02'],
        ['in {{"..."}}', '{{= {{"a {{f"b"}} {{= "c"}}"}} }}', 'a {{f"b"}} {{= "c"}}', 'a b c'],
        ['in a string', '{{= "{{= X : p(X) }}" }}', '{{= X : p(X) }}', '1\n2'],
        ['three levels', '{{= {{f"{{= {{f"{{= {{f"${Z}"}} : p(Z) }}"}} }}"}} }}', null, '1\n2'],
    ])('are expanded by the next stage: %s', async (_name, text, one_stage, all_stages) => {
        if (one_stage !== null) expect(await expand(text, P)).toBe(one_stage);
        expect(await expand(text, P, true)).toBe(all_stages);
    });

    it('stops if the stages never end', async () => {
        // the query joins its own text from three strings
        const query = '{ #show (A,B,C) : q(A,B,C). #show term_separator(""). }';
        const data = `q("x{","${query.replaceAll('"', '\\"')}","}")`;
        await expect(expand(`{${query}}`, [data], true)).rejects.toThrow('topped after 100 stages');
    });
});

describe('strings in the text', () => {
    it('are given with their quotes, and with their value for {{f"..."}}', async () => {
        expect(await expand('{ title: {{"a "b"\\"}} }')).toBe('{ title: "a \\"b\\"\\\\" }');
        expect(await expand('x {{f"${1+1:%03d} "a"\nb"}} y')).toBe('x 002 "a"\nb y');
    });

    it('keep backslashes', async () => {
        expect(await expand('{{= {{"C:\\new\\\\tmp"}} }}')).toBe('C:\\new\\\\tmp');
        expect(await expand('{{= "a\\\\nb\\nc" }}')).toBe('a\\nb\nc');
    });

    it('may have terms with strings and colons', async () => {
        expect(await expand('{{= {{f"${@string_format("a:%s}", X)}${X:%-3d}|"}} : p(X) }}', ['p(1)'])).toBe('a:1}1  |');
    });
});

describe('persistent atoms', () => {
    it.each([
        ['{{+ separator(",") }}{{= X : p(X) }};{{-}}{{= X : p(X) }}', '1,2;1\n2'],
        ['{{* #show separator(","). #show prefix("<"). }}{{= X : p(X) }}', '<1,<2'],
        ['{{* separator(",") }}{{= X : p(X) }}', '1,2'],
        ['{{+ (X,) : p(X) }}{{= separator(";") }}', '1;2'],
    ])('%s', async (text, expected) => {
        expect(await expand(text, ['p(1)', 'p(2)'])).toBe(expected);
    });
});

describe('queries in the data', () => {
    const QUERY = '{{= X : p(X) }}';
    const atoms = ['p(1)', `t("${QUERY}")`, 't2("a {{ b }}} {{{")', `b("${Base64.encode(QUERY)}")`, `j("${Base64.encode(JSON.stringify({ a: { b: QUERY } }))}")`];

    it.each([
        ['a string', '{{= X : t(X) }}', QUERY],
        ['braces that are not a query', '{{= X : t2(X) }}', 'a {{ b }}} {{{'],
        ['in an inner query', '{{= {{f"{{= "${X}, " }}{{= Y : p(Y) }}"}} : t(X) }}', `${QUERY}, 1`],
        ['compared by an inner query', '{{= {{f"{{= "same" : t("${X}") }}"}} : t(X) }}', 'same'],
        ['base64', '{{= base64(X) : b(X) }}', QUERY],
        ['json', '{{= json(X, "$.a") : j(X) }}', `{"b":"${QUERY}"}`],
        ['json as facts', '{{= json(X, "$.a.b", f) : j(X) }}', `f("${QUERY}").`],
    ])('are text: %s', async (_name, text, expected) => {
        expect(await expand(text, atoms, true)).toBe(expected);
        if (!text.includes('{{f')) expect(await expand(text, atoms)).toBe(expected);
    });
});

describe('persistent atoms in the next stages', () => {
    const inner = '{{= {{f"{{= X : p(X) }}"}} }}';

    it.each([
        ['are those of where the query was written', `{{+ separator(",") }}${inner};{{-}}${inner};{{+ separator("/") }}${inner}`, '1,2;1\n2;1/2'],
        ['also for {{* }}', `{{* #show separator(","). }}${inner}`, '1,2'],
        ['not before they are written', `${inner}{{+ separator(",") }}`, '1\n2'],
        ['also after more stages', '{{+ separator(",") }}{{= {{f"{{= {{f"{{= X : p(X) }}"}} }}"}} }}', '1,2'],
        ['are less important than those of the query', '{{+ separator(",") }}{{= {{f"{{ #show X : p(X). #show separator(";"). }}"}} }}', '1;2'],
        ['prefix is for both', '{{+ prefix("-") }}{{= {{f"${X}:{{= Y : p(Y), Y != ${X} }}"}} : p(X) }}', '-1:-2\n-2:-1'],
        ['{{-}} in the inner text', `{{+ separator(",") }}{{= {{f"{{-}}{{= X : p(X) }}"}} }};${inner}`, '1\n2;1,2'],
        ['{{+ }} in the inner text', '{{+ separator(",") }}{{= {{f"{{-}}{{+ separator("/") }}{{= X : p(X) }}"}} }}', '1/2'],
        ['are in the text around, too', '{{+ separator(",") }}{{= "{" }}{{= "{" }}= X : p(X) }}', '1,2'],
    ])('%s', async (_name, text, expected) => {
        expect(await expand(text, ['p(1)', 'p(2)'], true)).toBe(expected);
    });
});

describe('the predicates of the answer', () => {
    it.each([
        ['show', '{{ #show show((X,"v"),K) : d(K,X). #show show(tr(X,"v"),K) : d(K,X). #show sort(-2). }}', '|2|v|\n|1|v|\n2, v\n1, v'],
        ['tables', '{{ #show th("A", center("B"), right(c)). #show tr(X,"v",K) : d(K,X). }}', '|A|B|c|\n|:-|:-:|-:|\n|1|v|a|\n|2|v|b|'],
        ['matrix', '{{ #show matrix(0,2,"B"). #show matrix(X,1,X,"v") : d(_,X). #show term_separator("-"). }}', '||B|\n|-|-|\n|1-v|\n|2-v|'],
        ['lists', '{{ #show ul(X) : d(_,X). #show ol(X,"y") : d(_,X), X > 1. #show prefix("<"). #show suffix(">"). #show sort(1,-2). }}', '- <1>\n- <2>\n1. <2, y>'],
        ['encoded', `{{ #show base64("${Base64.encode('a\nb')}"). #show qrcode("q"). #show png("AAAA"). #show sort(1). }}`, null],
        ['tree', '{{ #show tree(t,node(a,"a[{CHILDREN}]")). #show tree(t,node(b,"$&<{CHILDREN}>")). #show tree(t,node(c,"c")). #show tree(t,link(a,b)). #show tree(t,link(b,c)). #show tree(t,root(a),separator(";")). }}', 'a[$&<c>]'],
        ['trees with their options apart', '{{ #show tree(t,node(1,"+ @")). #show tree(t,node(2,"x")). #show tree(t,link(1,2)). #show tree(t,children_on("@")). #show tree(t,root(1)). }}', '+ x'],
    ])('%s', async (_name, text, expected) => {
        const res = await expand(text, ['d(a,1)', 'd(b,2)']);
        if (expected !== null) return expect(res).toBe(expected);
        expect(res.split('\n').sort()).toEqual(['![](data:image/png;base64,AAAA)', '[q](qrcode)', 'a', 'b'].sort());
    });

    it.each([
        ['{{= f(1) }}', 'Unknown predicate: f - Should you try (TERM,)?'],
        ['{{= separator(1) }}', 'Wrong argument: separator(1)'],
        ['{{= sort(0) }}', 'Wrong terms: sort(0)'],
        ['{{= show(f(1)) }}', 'Invalid atom: show(f(1))'],
        ['{{= show(constructor(1)) }}', 'Invalid atom: show(constructor(1))'],
        ['{{= png(1,2) }}', 'Invalid atom: png(1,2): wrong number of terms'],
        ['{{ #show tree(t,root(a)). #show tree(t,node(a,"{CHILDREN}")). #show tree(t,link(a,a)). }}', 'Invalid atom: tree(t,root(a)): the tree has a cycle on a'],
        ['{{= tree(t,root(a)) }}', 'Invalid atom: tree(t,root(a)): the tree has no node a'],
    ])('warns about %s', async (text, warning) => {
        expect(await expand_with_warnings(text)).toEqual(['', [`${warning} (Mustache query in #1)`]]);
    });
});
