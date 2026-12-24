import {decode_places, encode_places, is_page, PAGE, type Place} from "./view";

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

    it('a page has no title bars and no editing', () => {
        expect(is_page(PAGE)).toBe(true);
        expect(is_page({show_ingredient_headers: false, readonly_ingredients: false})).toBe(false);
        expect(is_page({show_ingredient_headers: true, readonly_ingredients: true})).toBe(false);
    });
});
