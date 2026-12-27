import {describe, expect, it} from 'vitest';
import {HOW_TO_SUGGEST, can_suggest, place_of, quote_texts, read_suggestions, split_suggestions} from './suggested_ingredients';

const ALL: Record<string, Record<string, unknown>> = {
    'Search Models': {rules: '', number: 1, raises: true},
    'Select Predicates': {predicates: [], echo: false},
    'Javascript': {code: ''},
    'Server': {url: ''},
};
const kitchen = {
    operations: Object.keys(ALL),
    defaults: (operation: string) => ({show: true, stop: false, ...ALL[operation]}),
    common: ['show', 'stop'],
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
        expect(await read(example.content)).toEqual({after: 2, ingredients: [
            {operation: 'Search Models', options: {rules: 'reach(X,Y) :- link(X,Y).'}, problem: undefined, warning: undefined}]});
    });

    it('have only the options that change something, not the common ones', async () => {
        const {ingredients, after} = await read('- after: 2\n  operation: search models\n  options:\n    rules: 1\n    number: "0"\n    raises: true\n    show: false\n    on_error: continue');
        expect(after).toBe(2);
        expect(ingredients[0]).toMatchObject({operation: 'Search Models', options: {rules: '1', number: 0}});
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
        expect(await problem('- operation: Search Models\n  options:\n    program: a.')).toBe('Search Models has no option "program". Its options are: rules, number, raises');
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
});

it('small local models are not told of the blocks', () => {
    expect(['Qwen3.5-4B-q4f16_1-MLC', 'gemma-2-9b-it-q4f16_1-MLC', 'Llama-3.1-8B-Instruct-q4f32_1-MLC-1k'].filter(can_suggest)).toHaveLength(3);
    expect(['Qwen3.5-2B-q4f16_1-MLC', 'Qwen3.5-0.8B-q4f16_1-MLC', 'Llama-3.2-3B-Instruct-q4f16_1-MLC', 'unknown'].filter(can_suggest)).toEqual([]);
});
