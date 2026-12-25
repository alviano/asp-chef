// How a recipe is shown: this is saved in its link.

/** Where Input and Output are: in the column at the side, in the recipe (Input before it, Output after it), or nowhere. */
export type Place = 'side' | 'recipe' | 'hidden';

/** The colors of a page: chosen by the author, or as the system of the reader. */
export type PageColors = 'light' | 'dark' | 'reader';

export interface View {
    input_place: Place;
    output_place: Place;
    show_operations: boolean;
    show_ingredient_headers: boolean;
    readonly_ingredients: boolean;
    show_ingredient_details: boolean;
    show_help: boolean;
    page_colors: PageColors;
}

/** What readers see of a recipe shared as a page: the results, no bars and no editing. */
export const PAGE = {
    show_operations: false,
    show_ingredient_headers: false,
    readonly_ingredients: true,
    show_ingredient_details: true,
    show_help: false,
};

/** Recipes shared before 2.0 without title bars and without editing are pages, too. */
export function is_page(view: Pick<View, 'show_ingredient_headers' | 'readonly_ingredients'>): boolean {
    return !view.show_ingredient_headers && view.readonly_ingredients;
}

/** The colors in the JSON of a recipe: light if not there (as before they could be chosen) or not valid. */
export function decode_page_colors(value: unknown): PageColors {
    return value === 'dark' || value === 'reader' ? value : 'light';
}

/** The places in the JSON of a recipe. `show_io_panel` is enough (as before 2.0) if both are at the side or hidden. */
export function encode_places(input_place: Place, output_place: Place) {
    const show_io_panel = input_place === 'side' || output_place === 'side';
    const implied = show_io_panel ? 'side' : 'hidden';
    return {
        show_io_panel,
        ...(input_place !== implied && {input_place}),
        ...(output_place !== implied && {output_place}),
    };
}

/** The number of the ingredient (from 1) after which Input or Output is, in the JSON of a recipe; undefined if not valid. */
export function decode_after(value: unknown, length: number): number | undefined {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= length ? value : undefined;
}

export function decode_places(json: {[key: string]: unknown}) {
    const place = (value: unknown): Place => value === 'side' || value === 'recipe' || value === 'hidden' ? value :
        json.show_io_panel === false ? 'hidden' : 'side';
    return {input_place: place(json.input_place), output_place: place(json.output_place)};
}
