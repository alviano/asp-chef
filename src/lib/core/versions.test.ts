import { describe, expect, it } from 'vitest';
import { compress } from '$lib/core/recipe_format';
import { address_of_link } from '$lib/core/versions';

const link = (json: object) => `#${compress(json)}%21`;
const V1 = 1, V2 = 2;

describe('address_of_link', () => {
    it('sends recipes of version 1, or without a version, to v1', () => {
        for (const json of [{recipe: []}, {version: 0, recipe: []}, {version: 1, recipe: []}]) {
            expect(address_of_link(link(json), V2)).toBe('/v1');
            expect(address_of_link(link(json), V1)).toBeUndefined();
        }
    });

    it('sends recipes from version 2 to the main address', () => {
        for (const version of [2, 3]) {
            expect(address_of_link(link({version, recipe: []}), V1)).toBe('');
            expect(address_of_link(link({version, recipe: []}), V2)).toBeUndefined();
        }
    });

    it('reads the version of the recipe after an input (/open and /headless)', () => {
        expect(address_of_link(`#${compress({input: 'a.'})};${link({recipe: []}).slice(1)}`, V2)).toBe('/v1');
        expect(address_of_link(`#;${link({version: 2, recipe: []}).slice(1)}`, V1)).toBe('');
    });

    it('keeps here empty and broken links', () => {
        for (const hash of ['', '#', '#;', '#abc', '#abc!', '#%', '#%21', link({recipe: []}).slice(0, -5), link({version: '2'}), link({version: -1})]) {
            expect(address_of_link(hash, V1)).toBeUndefined();
            expect(address_of_link(hash, V2)).toBeUndefined();
        }
    });
});
