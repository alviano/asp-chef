import {still_there} from "./places.svelte";
import {decode_after, decode_page_colors, decode_places, encode_places, is_page, PAGE, type Place} from "./view";

describe('how a recipe is shown', () => {
    const places: Place[] = ['side', 'recipe', 'hidden'];

    it('keeps the places in the link', () => {
        for (const input_place of places) {
            for (const output_place of places) {
                expect(decode_places(encode_places(input_place, output_place))).toEqual({input_place, output_place});
            }
        }
    });

    it('reads and writes the links of before 2.0', () => {
        expect(encode_places('side', 'side')).toEqual({show_io_panel: true});
        expect(encode_places('hidden', 'hidden')).toEqual({show_io_panel: false});
        expect(decode_places({})).toEqual({input_place: 'side', output_place: 'side'});
        expect(decode_places({show_io_panel: false})).toEqual({input_place: 'hidden', output_place: 'hidden'});
        expect(decode_places({input_place: 'x', output_place: 3})).toEqual({input_place: 'side', output_place: 'side'});
    });

    it('reads after which ingredient a panel is, if it exists', () => {
        expect([1, 3, 0, 4, 1.5, '1', null, undefined].map(value => decode_after(value, 3)))
            .toEqual([1, 3, undefined, undefined, undefined, undefined, undefined, undefined]);
    });

    it('reads the colors of a page: light if not chosen', () => {
        expect(['dark', 'reader', 'light', undefined, 'x', 1].map(decode_page_colors))
            .toEqual(['dark', 'reader', 'light', 'light', 'light', 'light']);
    });

    it('a panel after a removed ingredient goes after the previous one', () => {
        const before = ['a', 'b', 'c', 'd'];
        expect(still_there(undefined, before, before)).toBe(undefined);
        expect(still_there('c', before, ['c', 'a'])).toBe('c');
        expect(still_there('c', before, ['a', 'b', 'd'])).toBe('b');
        expect(still_there('c', before, ['a', 'd'])).toBe('a');
        expect(still_there('c', before, ['d'])).toBe(undefined);
        expect(still_there('x', before, ['d'])).toBe(undefined);
    });

    it('a page has no title bars and no editing', () => {
        expect(is_page(PAGE)).toBe(true);
        expect(is_page({show_ingredient_headers: false, readonly_ingredients: false})).toBe(false);
        expect(is_page({show_ingredient_headers: true, readonly_ingredients: true})).toBe(false);
    });
});
