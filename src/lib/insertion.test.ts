import {describe_place, other_side, insertion_index} from "./insertion";
import {first_sentence, search} from "./palette";

const recipe = (...operations: string[]) => operations.map((operation, index) => ({id: String(index), operation, options: {}}));

describe('the place of new ingredients', () => {
    it('is the end, the interceptor or the given index', () => {
        expect(insertion_index(recipe())).toBe(0);
        expect(insertion_index(recipe('Nop', 'Nop'))).toBe(2);
        expect(insertion_index(recipe('Nop', 'Interceptor', 'Nop'))).toBe(1);
        expect(insertion_index(recipe('Nop', 'Interceptor', 'Nop'), 0)).toBe(0);
    });

    it('is described by the previous ingredient', () => {
        expect(describe_place(recipe('Graph', 'Nop'), 1)).toBe('after #1. Graph');
        expect(describe_place(recipe('Graph'), 0)).toBe('at the start of the recipe');
        expect(describe_place([], 0)).toBe('in the recipe');
    });
});

describe('the search of operations', () => {
    const names = ['Merge', 'Optimize', 'Set Optimization Strategy', '@deprecated/Optimize Old', 'Split', 'Unique'];
    const found = (text: string) => search(names, name => name, text);

    it('finds names with all the words, those that start with the text first, deprecated ones last', () => {
        expect(found('opt')).toEqual(['Optimize', 'Set Optimization Strategy', '@deprecated/Optimize Old']);
        expect(found('strat SET')).toEqual(['Set Optimization Strategy']);
        expect(found('zzz')).toEqual([]);
        expect(found(' ')).toHaveLength(names.length);
        expect(found('(')).toEqual([]);
    });

    it('describes an operation with the first sentence of its documentation', () => {
        expect(first_sentence('The **Graph** operation shows one model in `input` as a graph. More.\n\nOther.'))
            .toBe('Shows one model in input as a graph');
        expect(first_sentence('Opens [this](https://example.org) for\nyou.')).toBe('Opens this for you');
        expect(first_sentence('__This is bold!__')).toBe('This is bold!');
        expect(first_sentence('Decodes `__base64__` and `__x__`.')).toBe('Decodes __base64__ and __x__');
        expect(first_sentence('Its _brave consequences_, in __base64__ or a_b_c.')).toBe('Its brave consequences, in __base64__ or a_b_c');
        expect(first_sentence('')).toBe('');
    });
});

test("the other side of an ingredient", () => {
    expect([0, 1, 3].map(other_side)).toEqual([1, 0, 2]);
});
