import type { Model } from '$lib/core/atoms';
import { is_valid_predicate, rename_predicate } from '$lib/core/atoms';
import {Option, type OperationContext, type Options} from '$lib/core/operation';
import { decode_recipe_json } from '$lib/core/recipe_format';
import { RecipeError } from '$lib/core/pipeline';

export const operation = "Recipe";

export const default_extra_options = {
    name: Option('', "The name of the remote recipe", "string"),
    url: Option('', "The URL of the remote recipe", "string"),
    locked: Option(false, "Whether the recipe is locked for editing", "boolean"),
    predicate_mapping: Option([], "List of predicate mappings for the recipe", "[predicate_name, predicate_name][]"),
};

/**
 * A nested recipe: the ingredients of the recipe at `url` are applied to the input (after renaming predicates as
 * given by `predicate_mapping`). The UI receives the URL and the ingredients (to show them).
 */
export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const predicate_mapping = options.predicate_mapping ? new Map(
        options.predicate_mapping
            .filter(([key, value]) => key !== value && is_valid_predicate(key) && is_valid_predicate(value))
            .map(([key, value]) => [value, key])
    ) : new Map();
    input = input.map((part) => part.map((atom) =>
        predicate_mapping.has(atom.predicate) ? rename_predicate(atom, predicate_mapping.get(atom.predicate)) : atom));

    if (options.url === '') {
        return input;
    }
    const saved = await context.saved_recipe?.(options.name, options.url);
    const recipe_url = saved ?? await context.expand_short_link(options.url);
    if (saved === undefined && recipe_url !== options.url) {
        context.notify(`Fetched recipe ${recipe_url.substring(0, 25)}...`, { position: "top-left", color: "info" });
    }
    if (recipe_url.indexOf('#') === -1) {
        context.error('Error: invalid URL, must contain #. Forward input.');
        return input;
    }

    let res = input;
    try {
        const ingredients = decode_recipe_json(recipe_url.split('#')[1]).recipe;
        await context.show(recipe_url, ingredients);
        res = await context.run_ingredients(ingredients, input, (output) => { res = output; });
    } catch (error) {
        // the output so far, and the error of the operation that failed
        context.error(error instanceof RecipeError ? error.cause : error, res);
    }
    return res;
}
