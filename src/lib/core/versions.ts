// The versions of the app in the site, and which one opens a recipe (no UI).
//
//   /v1/   recipes of version 0 and 1 (or without a version): the app as it was before 2.0
//   /      recipes from version 2 (/v2/, the address of the preview of 2.0, redirects there)
import { compress, uncompress, RECIPE_FORMAT_VERSION } from '$lib/core/recipe_format';

export const V1_ADDRESS = '/v1';
export const V2_ADDRESS = '';

/** The address of the app for the recipes of a version, if it is not this app (whose recipes have version `current`). */
export function address_of_version(version: number, current = RECIPE_FORMAT_VERSION): string | undefined {
    if (current < 2) {
        return version < 2 ? undefined : V2_ADDRESS;
    }
    return version < 2 ? V1_ADDRESS : undefined;
}

/**
 * The address of the app for the recipe in a link (what follows `#`, as `<recipe>!` or `<input>;<recipe>!`), if it is not
 * this app. A broken link has no other address: this app says what is wrong.
 */
export function address_of_link(hash: string, current = RECIPE_FORMAT_VERSION): string | undefined {
    try {
        const recipe = decodeURI(hash).replace(/^#/, '').split(';').pop() || '';
        if (!recipe.endsWith('!')) {
            return undefined;
        }
        const version = (uncompress(recipe.slice(0, -1)) as {version?: unknown} | null)?.version ?? 0;
        return typeof version === 'number' && Number.isInteger(version) && version >= 0 ?
            address_of_version(version, current) : undefined;
    } catch {
        return undefined;
    }
}

/**
 * The address that opens a copy of a recipe (`<recipe>!`) in v1: the same recipe, saved with version 1. The format is the
 * same: v1 ignores the options that it does not have.
 */
export function address_in_v1(serialized_recipe: string): string {
    const recipe = decodeURI(serialized_recipe);
    const json = recipe ? uncompress(recipe.slice(0, -1)) as object : {recipe: []};
    return `${V1_ADDRESS}/#${compress({...json, version: 1})}%21`;
}
