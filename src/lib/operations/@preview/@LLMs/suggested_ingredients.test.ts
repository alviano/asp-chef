import {describe, expect, it} from 'vitest';
import {HOW_TO_CHANGE, HOW_TO_SUGGEST, SeenRecipe, can_suggest, changed_lines, check_request, content_of, place_of, quote_texts, read_suggestions, split_suggestions, templates_problem} from './suggested_ingredients';

const ALL: Record<string, Record<string, unknown>> = {
    'Search Models': {rules: '', number: 1, raises: true, decode_predicate: '__base64__'},
    'Select Predicates': {predicates: [], echo: false},
    'Javascript': {code: ''},
    'Server': {url: ''},
    '@dumbo/Expand Templates': {program_predicate: '__program__'},
};
const kitchen = {
    operations: Object.keys(ALL),
    defaults: (operation: string) => ({show: true, stop: false, ...ALL[operation]}),
    common: ['show', 'stop', 'readonly'],
    ingredients: new Map([
        [2, {operation: 'Search Models', options: {show: true, rules: 'a.\nb.', number: 1, raises: true}}],
        [3, {operation: 'Select Predicates', options: {predicates: ['a'], echo: false}}],
        [4, {operation: 'Search Models', options: {readonly: true, rules: '', number: 1, raises: true}}],
    ]),
    text_limit: Infinity,
};
const read = (yaml: string) => read_suggestions(yaml, kitchen);
const block = (code: string, language = 'recipe') => `\`\`\`${language}\n${code}\n\`\`\``;

describe('the ingredients in an answer', () => {
    it('are found with the text around them', () => {
        const code = '- operation: Unique\n  options: {}';
        expect(split_suggestions(`Use this:\n\n${block(code)}\n\nDone.`)).toEqual([
            {type: 'text', content: 'Use this:\n\n'}, {type: 'recipe', content: code}, {type: 'text', content: '\n\nDone.'}]);
        expect(split_suggestions(block(code, 'yaml'))).toEqual([{type: 'recipe', content: code}]);
        expect(split_suggestions(`1. So:\n   \`\`\`recipe\n   - operation: Unique\n   \`\`\``)[1]).toEqual({type: 'recipe', content: '- operation: Unique'});
    });

    it('are not other code, nor a block that is not complete', () => {
        for (const text of [block('a :- b.', 'asp'), block('server: x', 'yaml'), '```recipe\n- operation: Unique', 'No code.', '']) {
            expect(split_suggestions(text)).toEqual([{type: 'text', content: text}]);
        }
    });

    it('are shown once', () => {
        const code = block('- operation: Unique');
        expect(split_suggestions(`${code}\nOr:\n${code}`).map(({type}) => type)).toEqual(['recipe', 'text']);
    });

    it('can have code blocks in their texts', () => {
        const code = '- operation: Search Models\n  options:\n    rules: |\n      ```\n      x\n      ```';
        expect(split_suggestions(block(code))).toEqual([{type: 'recipe', content: code}]);
    });

    it('are read as the model is told to write them', async () => {
        const [, example] = split_suggestions(HOW_TO_SUGGEST);
        expect(await read(example.content)).toEqual({ingredients: [
            {kind: 'add', after: 2, operation: 'Search Models', options: {rules: 'reach(X,Y) :- link(X,Y).'}, problem: undefined, warning: undefined}]});
    });

    it('have only the options that change something, not the common ones', async () => {
        const {ingredients} = await read('- after: 2\n  operation: search models\n  options:\n    rules: 1\n    number: "0"\n    raises: true\n    show: false\n    on_error: continue');
        expect(ingredients[0]).toMatchObject({kind: 'add', after: 2, operation: 'Search Models', options: {rules: '1', number: 0}});
        expect(ingredients[0].problem).toBeUndefined();
    });

    it('are read also with the options beside the operation, or without the list', async () => {
        expect((await read('operation: Search Models\nrules: a.')).ingredients).toMatchObject([{options: {rules: 'a.'}}]);
        expect((await read('- operation: Unique\n- operation: Select Predicates\n  options:')).ingredients).toMatchObject([{problem: expect.stringContaining('no operation "Unique"')}, {options: {}}]);
    });

    it('have lists also when they are written as texts', async () => {
        const predicates = async (value: string) => (await read(`- operation: Select Predicates\n  options:\n    predicates: ${value}`)).ingredients[0].options.predicates;
        expect(await predicates('a')).toEqual(['a']);
        expect(await predicates('|\n      - a\n      - b')).toEqual(['a', 'b']);
        expect(await predicates('[a, b]')).toEqual(['a', 'b']);
    });

    it('say what is wrong', async () => {
        const problem = async (yaml: string) => { const {ingredients, problem} = await read(yaml); return problem ?? ingredients[0].problem; };
        expect(await problem('- operation: Search\n')).toBe('there is no operation "Search"; similar ones: Search Models');
        expect(await problem('- operation: Search Models\n  options:\n    program: a.')).toBe('Search Models has no option "program". Its options are: rules, number, raises, decode_predicate');
        expect(await problem('- operation: Search Models\n  options:\n    number: many')).toContain('must be a number');
        expect(await problem('- operation: [\n')).toContain('not valid YAML');
        expect(await problem('- options: {operation: x}')).toBe('an ingredient has no operation');
    });

    it('that run code, or name a site, have a warning', async () => {
        const warning = async (yaml: string) => (await read(yaml)).ingredients[0].warning;
        expect(await warning('- operation: Javascript\n  options:\n    code: alert(1)')).toContain('runs JavaScript');
        expect(await warning('- operation: Server\n  options:\n    url: https://evil.test/x')).toContain('It names evil.test');
        expect(await warning('- operation: Search Models\n  options:\n    rules: a.')).toBeUndefined();
    });
});

describe('texts on one line', () => {
    it.each([
        ['rules: #show a/0.', '#show a/0.'],
        ['rules: a. #show a/0.', 'a. #show a/0.'],
        ['rules: {a}. % choice', '{a}. % choice'],
        ['rules: %* c *% a.', '%* c *% a.'],
        ['rules: "a. #show b/0."', 'a. #show b/0.'],
        ['rules: a :- b.', 'a :- b.'],
        ['rules: |\n      number: {a} #b', 'number: {a} #b'],
    ])('%s is not changed by YAML', async (option, rules) => {
        expect((await read(`- operation: Search Models\n  options:\n    ${option}\n    number: 0`)).ingredients).toMatchObject([{options: {rules, number: 0}}]);
    });

    it('leave lists and objects as they are', () => {
        for (const line of ['  predicates: [a, b]', '  x: {"a": 1}', '  x: {}', '- operation: Unique']) {
            expect(quote_texts(line)).toBe(line);
        }
    });
});

it('the place is the one that the model saw, also if the recipe has changed', () => {
    const then = ['a', 'b', 'c', 'AI'];
    expect(place_of(undefined, then, then, 'AI')).toBe(3);
    expect(place_of(1, then, then, 'AI')).toBe(1);
    expect(place_of(0, then, then, 'AI')).toBe(0);
    expect(place_of(2, then, ['b', 'new', 'c', 'AI'], 'AI')).toBe(1);
    expect(place_of(2, then, ['a', 'c', 'AI'], 'AI')).toBe(2);      // it is not there any more: the end
    expect(place_of(4, then, [...then, 'd'], 'AI')).toBe(3);        // never below the assistant
    expect(place_of(9, then, then, 'AI')).toBe(3);

    // before the Interceptor: just after it is as at it, elsewhere is another place
    const marked = ['a', 'I', 'b', 'AI'];
    expect([undefined, 0, 1, 2, 3].map(after => place_of(after, marked, marked, 'AI', 'I'))).toEqual([1, 0, 1, 1, 3]);
    expect(place_of(1, ['I', 'AI'], ['I', 'AI'], 'AI', 'I')).toBe(0);
    expect(place_of(undefined, ['a', 'AI', 'I'], ['a', 'AI', 'I'], 'AI', 'I')).toBe(1);       // it is below the assistant
});

it('small local models are not told of the blocks', () => {
    expect(['Qwen3.5-4B-q4f16_1-MLC', 'gemma-2-9b-it-q4f16_1-MLC', 'Llama-3.1-8B-Instruct-q4f32_1-MLC-1k'].filter(can_suggest)).toHaveLength(3);
    expect(['Qwen3.5-2B-q4f16_1-MLC', 'Qwen3.5-0.8B-q4f16_1-MLC', 'Llama-3.2-3B-Instruct-q4f16_1-MLC', 'unknown'].filter(can_suggest)).toEqual([]);
});

describe('changes to the ingredients that are there', () => {
    const one = async (yaml: string, more = {}) => (await read_suggestions(yaml, {...kitchen, ...more})).ingredients[0];

    it('are read as the model is told to write them', async () => {
        const [, example] = split_suggestions(HOW_TO_CHANGE);
        expect((await read(example.content.replace('change: 1', 'change: 2'))).ingredients).toMatchObject([
            {kind: 'change', target: 2, operation: 'Search Models', options: {number: 0}},
            {kind: 'remove', target: 3, operation: 'Select Predicates', options: {}}]);
        expect(split_suggestions(block('- remove: 3', 'yaml'))[0].type).toBe('recipe');
        expect(split_suggestions(block('remove: something', 'yaml'))[0].type).toBe('text');
    });

    it('have only what becomes different, also to a default', async () => {
        expect(await one('- change: 3\n  options:\n    predicates: []\n    echo: false')).toMatchObject({kind: 'change', options: {predicates: []}, problem: undefined});
        expect(await one('- change: "#2"\n  operation: search models\n  options:\n    rules: |\n      a.\n      c.')).toMatchObject({kind: 'change', target: 2, options: {rules: 'a.\nc.'}});
        expect((await one('- change: 2\n  options:\n    number: 0\n    rules: null')).options).toEqual({number: 0});
        expect((await one('- change: 2\n  options:\n    number: 1')).problem).toBe('#2 is already like this');
    });

    it('are not stopped by what stays as it is', async () => {
        const {ingredients} = await read('- change: 2\n- operation: Search Models\n  after: 2\n  options: {rules: c.}\n- change: 3');
        expect(ingredients.map(({kind, problem}) => [kind, problem])).toEqual([['add', undefined]]);
        expect((await read('- change: 2\n- change: 3')).ingredients.map(({problem}) => problem)).toEqual(['#2 is already like this', '#3 is already like this']);
    });

    it('add ingredients one after the other, also if the model counts those just added', async () => {
        const places = async (...after: number[]) => (await read(after.map(n => `- operation: Search Models\n  after: ${n}`).join('\n'))).ingredients.map(({after}) => after);
        expect(await places(0, 1, 2)).toEqual([0, undefined, undefined]);
        expect(await places(2, 2)).toEqual([2, undefined]);
        expect(await places(0, 3)).toEqual([0, 3]);
    });

    it('tell of an error that is probably not wanted', async () => {
        const doubts = async (yaml: string) => (await read(yaml)).ingredients[0].doubt;
        expect(await doubts('- change: 2\n  options: {number: 0}')).toContain('raises must be false');
        expect(await doubts('- change: 2\n  options: {number: 0, raises: false}')).toBeUndefined();
        expect(await doubts('- change: 2\n  options: {number: 3}')).toBeUndefined();
        expect(check_request(await read('- change: 2\n  options: {number: 0}\n- change: 9'), ['DOCS'])).toMatch(/no ingredient #9[^]*raises must be false[^]*DOCS/);
    });

    it('do not apply templates where nobody expands them', async () => {
        const problems = async (yaml: string) => (await read(yaml)).ingredients.map(({problem}) => problem);
        const rules = 'options: {rules: "__apply_template__(\\"@dumbo/transitive closure\\", (relation, link))."}';
        expect((await problems(`- change: 2\n  ${rules}`))[0]).toContain('Search Models does not expand templates');
        expect(await problems(`- operation: Search Models\n  ${rules}\n- operation: "@dumbo/Expand Templates"`)).toEqual([undefined, undefined]);
        const doubts = async (yaml: string) => (await read(yaml)).ingredients.map(({doubt}) => doubt?.slice(0, 19));
        const expand = (after: number) => `- operation: "@dumbo/Expand Templates"\n  after: ${after}`;
        const solve = 'options: {decode_predicate: __program__, rules: ""}';
        const {ingredients: [, moved]} = await read(`- change: 2\n  ${solve}\n${expand(3)}`);
        expect([moved.after, moved.doubt]).toEqual([1, undefined]);      // above what solves it
        expect(await doubts(`${expand(3)}\n- operation: Select Predicates`)).toEqual(['No ingredient below', undefined]);
        expect(await doubts(`- change: 2\n  ${solve}\n${expand(0)}`)).toEqual([undefined, undefined]);
        expect(await doubts(`${expand(3)}\n- operation: Search Models\n  ${solve}`)).toEqual([undefined, undefined]);
        expect(await doubts(expand(0))).toEqual(['No ingredient below']);
        expect(templates_problem({operation: 'Search Models', options: {rules: '% __apply_template__("x").\na.'}}, [])).toBeUndefined();
        const encode = {operation: 'Encode', options: {content: '__apply_template__("x").'}};
        expect(templates_problem(encode, ['Search Models'])).toContain('No ingredient expands the templates in Encode');
        expect(templates_problem(encode, ['@dumbo/Expand Templates'])).toBeUndefined();
        expect(templates_problem({operation: 'Encode', options: {content: 'a.'}}, [])).toBeUndefined();
    });

    it('replace an ingredient, with another operation', async () => {
        expect(await one('- change: 3\n  operation: Search Models\n  options:\n    rules: c.\n    number: 1')).toMatchObject(
            {kind: 'replace', target: 3, operation: 'Search Models', options: {rules: 'c.'}, problem: undefined});
        expect(await one('- change: 3\n  options:\n    operation: Search Models\n    rules: c.')).toMatchObject({kind: 'replace', operation: 'Search Models', options: {rules: 'c.'}, problem: undefined});
        expect(await one('- change: 3\n  options:\n    operation: Search Models\n    options:\n      rules: c.')).toMatchObject({kind: 'replace', operation: 'Search Models', options: {rules: 'c.'}, problem: undefined});
        expect(await one('- change: 5\n  operation: Search Models\n  options:\n    rules: c.')).toMatchObject({kind: 'add', options: {rules: 'c.'}, problem: undefined});
        expect(await one('- replace: 2\n  operation: Select Predicates')).toMatchObject({kind: 'replace', operation: 'Select Predicates', options: {}, problem: undefined});
    });

    it('remove some at once', async () => {
        expect((await read('- remove: [2, 3]')).ingredients.map(({kind, target}) => `${kind} ${target}`)).toEqual(['remove 2', 'remove 3']);
        expect((await read('- remove: 2\n- change: 2\n  options: {number: 0}')).problem).toBe('#2 is changed twice');
    });

    it('are refused where they cannot be done', async () => {
        expect((await one('- remove: 1')).problem).toContain('no ingredient #1');
        expect((await one('- change: 9\n  options: {number: 0}')).problem).toContain('no ingredient #9');
        expect((await one('- remove: 4')).problem).toBe('#4 is read-only');
        expect((await one('- change: 3\n  options: {rules: a.}')).problem).toContain('no option "rules"');
    });

    it('do not lose what the model has not seen', async () => {
        const change = '- change: 2\n  options:\n    rules: c.';
        expect((await one(change, {text_limit: 4})).problem).toContain('only a part of rules in #2');
        expect((await one(change, {text_limit: 5})).problem).toBeUndefined();
        expect((await one('- change: 2\n  options:\n    number: 0', {text_limit: 0})).problem).toBeUndefined();
        expect((await one('- operation: Search Models\n  options:\n    rules: |\n      a.\n      [... 30 characters left out ...]')).problem).toContain('only a part');
    });
});

it('the recipe seen by the model has numbers, and tells what was edited later', () => {
    const ingredient = (id: string, options = {}) => ({id, operation: 'Unique', options: {show: true, ...options}});
    const seen = new SeenRecipe([ingredient('a'), ingredient('b'), ingredient('c'), ingredient('AI')], 2, 3);
    expect([...seen.given].map(([number, {id}]) => `${number}${id}`)).toEqual(['2b', '3c']);
    expect(seen.with_limit(7)).toMatchObject({first: 2, last: 3, text_limit: 7});
    expect(content_of(ingredient('b', {show: false}), ['show'])).toBe(content_of(seen.ingredients[1], ['show']));
    expect(content_of(ingredient('b', {x: 1}), ['show'])).not.toBe(content_of(seen.ingredients[1], ['show']));
});

it('the changed lines are shown with those around them', () => {
    const show = (before: string, after: string) => changed_lines(before, after, 1).map(({kind, text}) => `${{same: ' ', old: '-', new: '+', gap: '~'}[kind]}${text}`);
    expect(show('1\n2\n3\n4\n5\n6', '1\n2\n3\nx\n5\n6')).toEqual(['~', ' 3', '-4', '+x', ' 5', '~']);
    expect(show('a', 'a\nb')).toEqual([' a', '+b']);
    expect(show('', 'a')).toEqual(['+a']);
    expect(show('a\nb', '')).toEqual(['-a', '-b']);
    expect(show('x\n'.repeat(2000), 'y\n'.repeat(2000)).length).toBe(4002);
});
