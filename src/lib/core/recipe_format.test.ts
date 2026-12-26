import { describe, expect, it } from 'vitest';
import { compress as dumbo_compress, uncompress as dumbo_uncompress } from 'dumbo-svelte';
import {
    compress, decode_recipe, decode_recipe_hash, decode_recipe_json, encode_recipe_json, migrate_recipe_json,
    RECIPE_FORMAT_VERSION, uncompress,
} from '$lib/core/recipe_format';

const ingredient = {id: 'x', operation: 'Search Models', options: {apply: true, stop: false, rules: 'b :- a.'}};

describe('recipe format', () => {
    it('compresses as dumbo-svelte (links stay compatible)', () => {
        const json = {input: ['a.'], recipe: [ingredient], text: 'àèì §'};
        expect(compress(json)).toBe(dumbo_compress(json));
        expect(uncompress(dumbo_compress(json))).toEqual(json);
        expect(dumbo_uncompress(compress(json))).toEqual(json);
    });

    it('reads links without a version (version 0) and records the current version', () => {
        const old_link = dumbo_compress({input: ['a.', 'b.'], recipe: [ingredient]}) + '!';
        const json = decode_recipe_json(old_link);
        expect(json.version).toBe(RECIPE_FORMAT_VERSION);
        expect(json.recipe).toEqual([ingredient]);
        expect(decode_recipe(old_link).input).toBe('a.§b.');
    });

    it('knows the old names of operations', () => {
        const recipe = ['ApexCharts', '@deprecated/ApexCharts', '@preview/SurveyJS', 'constructor'].map(operation => ({...ingredient, operation}));
        expect(decode_recipe_json(dumbo_compress({recipe}) + '!').recipe.map(({operation}) => operation))
            .toEqual(['@deprecated/Apex Charts', '@deprecated/Apex Charts', 'SurveyJS', 'constructor']);
    });

    it('writes the version', () => {
        const link = encode_recipe_json({input: ['a.'], recipe: [ingredient]});
        expect(link.endsWith('!')).toBe(true);
        expect(uncompress(link.slice(0, -1))).toMatchObject({version: RECIPE_FORMAT_VERSION});
        expect(decode_recipe_json(link).recipe).toEqual([ingredient]);
    });

    it('applies the migrations from the version of the recipe', () => {
        const rename = (from: string, to: string) => (json: any) => ({
            ...json,
            recipe: json.recipe.map((item: any) => item.operation === from ? {...item, operation: to} : item),
        });
        const migrations = [rename('A', 'B'), rename('B', 'C')];
        expect(migrate_recipe_json({recipe: [{operation: 'A'}]}, migrations))
            .toEqual({recipe: [{operation: 'C'}], version: 2});
        expect(migrate_recipe_json({version: 1, recipe: [{operation: 'A'}, {operation: 'B'}]}, migrations))
            .toEqual({recipe: [{operation: 'A'}, {operation: 'C'}], version: 2});
        expect(migrate_recipe_json({version: 2, recipe: [{operation: 'B'}]}, migrations))
            .toEqual({recipe: [{operation: 'B'}], version: 2});
    });

    it('refuses recipes of a newer format', () => {
        const link = compress({version: RECIPE_FORMAT_VERSION + 1, recipe: []}) + '!';
        expect(() => decode_recipe_json(link)).toThrow(/newer ASP Chef/);
        expect(() => migrate_recipe_json({version: -1})).toThrow(/Invalid version/);
    });

    it('does not echo an invalid version in the error (it comes from the link)', () => {
        // the value could be HTML meant to be injected into a page that shows the error
        const payload = '<img src=x onerror=alert(1)>';
        expect(() => migrate_recipe_json({version: payload})).toThrow(/Invalid version/);
        expect(() => migrate_recipe_json({version: payload})).not.toThrow(new RegExp(payload.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    });

    it('reads links with an input replacing the one of the recipe (/open, /headless)', () => {
        const hash = '#' + compress({input: 'x.'}) + ';' + encode_recipe_json({input: ['a.'], recipe: [ingredient]});
        const data = decode_recipe_hash(hash);
        expect(data.input).toBe('x.');
        expect(data.recipe).toEqual([ingredient]);
    });

    it.each([
        ['nothing', null, /must be an object/],
        ['a list', [1], /must be an object/],
        ['ingredients not in a list', {recipe: 'x'}, /ingredients must be a list/],
        ['an empty ingredient', {recipe: [ingredient, null]}, /ingredient #2/],
        ['an ingredient without options', {recipe: [{id: 'x', operation: 'Union'}]}, /ingredient #1/],
        ['an ingredient without operation', {recipe: [{id: 'x', options: {}}]}, /ingredient #1/],
        ['a list as encoded input', {encode_input: true, input: ['a.'], recipe: []}, /input must be text/],
        ['a text as input', {input: 'a.', recipe: []}, /input must be a list/],
    ])('refuses a recipe that is %s, or has it', (_name, json, message) => {
        expect(() => decode_recipe_json(compress(json) + '!')).toThrow(message);
    });

    it('accepts recipes without input, or without ingredients', () => {
        expect(decode_recipe(compress({encode_input: true, recipe: [ingredient]}) + '!').input).toBe('');
        expect(decode_recipe(compress({input: ''}) + '!')).toEqual({recipe: [], input: '', encode_input: false, decode_output: false});
    });

    it('refuses incomplete links', () => {
        expect(() => decode_recipe_json(compress({recipe: []}))).toThrow(/bang/);
    });
});
