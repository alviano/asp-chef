// The examples of the documentation: static/doc/examples/NAME.json, opened by the address /example/NAME (no UI).
// They are short to be read and changed: the options that are not written have their default value.
import { type Ingredient, encode_recipe_json } from '$lib/core/recipe_format';

export interface DocExample {
    /** The name of the recipe. */
    name: string;
    input?: string;
    /** The input is text, not a model. */
    encode_input?: boolean;
    decode_output?: boolean;
    recipe: { id?: string, operation: string, options?: Record<string, unknown> }[];
    /** What the recipe gives, checked by doc_examples.test.ts; null if it cannot run there (it needs a browser, or the network). */
    output: string | null;
}

const COMMON = {stop: false, apply: true, show: true, readonly: false, hide_header: false};

/** The ingredients of an example, with all their options. */
export function complete_example(example: DocExample, default_options: (operation: string) => Record<string, unknown>): Ingredient[] {
    return example.recipe.map(({id, operation, options}, index) => ({
        id: id ?? `example-${index + 1}`,
        operation,
        options: {...COMMON, ...default_options(operation), ...options},
    }));
}

/** The recipe of an example, as in a link after `#`. */
export function encode_example(example: DocExample, default_options: (operation: string) => Record<string, unknown>): string {
    const {name, input = '', encode_input = false, decode_output = false} = example;
    return encode_recipe_json({name, input: encode_input ? input : [input], encode_input, decode_output, recipe: complete_example(example, default_options)});
}

/** The links of the documentation to the examples begin with /example/, also if the app is at another address (/v2). */
export function link_examples(markdown: string, base: string): string {
    return markdown.replaceAll('](/example/', `](${base}/example/`);
}
