import { compress, uncompress } from '$lib/core/recipe_format';

/** The link that opens a copy of a recipe (`<recipe>!`) in version 2 of the app, at `address`: it is saved with version 2. */
export function link_in_new_version(address: string, serialized_recipe: string): string {
    const recipe = decodeURI(serialized_recipe);
    const json = recipe ? uncompress(recipe.slice(0, -1)) as object : {recipe: []};
    return `${address}#${compress({...json, version: 2})}%21`;
}
