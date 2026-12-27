// Store and Restore: which models an ingredient Restore can use.
import type {Ingredient} from "$lib/core/recipe_format";

export const STORE = 'Store';
export const RESTORE = 'Restore';

/** The position of the last Store that runs before the place `index` (-1: none). */
export function store_above(ingredients: Ingredient[], index: number): number {
    return ingredients.slice(0, index).findLastIndex(({operation, options}) => operation === STORE && options.apply);
}

/** How the ingredient at `position` is called: "#1. Store", or "#1. initial facts" if it has a name. */
export function store_name(ingredients: Ingredient[], position: number): string {
    const {operation, options} = ingredients[position];
    return `#${position + 1}. ${(operation === STORE && `${options.name ?? ''}`.trim()) || operation}`;
}

/** The positions of the ingredients that restore the models of the Store with this id. */
export function restores_of(ingredients: Ingredient[], id: string): number[] {
    return ingredients.flatMap(({operation, options}, index) => operation === RESTORE && options.store === id ? [index] : []);
}

/**
 * Why the ingredient at `index` cannot restore the models of `store` (undefined: it can).
 * `owner` is the ingredient that stored them: it differs from `store` if that is inside an ingredient Recipe.
 */
export function restore_problem(ingredients: Ingredient[], index: number, store: string, owner = store): string | undefined {
    if (!store) {
        return store_above(ingredients, index) === -1 ? "Add a Store above this ingredient."
            : "Choose the models to restore.";
    }
    const position = ingredients.findIndex(({id}) => id === owner);
    if (position === -1) {
        return "The Store of these models is not in the recipe.";
    }
    const name = store_name(ingredients, position);
    if (position > index) {
        return `${name} must be above this ingredient.`;
    }
    return ingredients[position].options.apply ? undefined : `${name} is skipped: nothing is stored.`;
}
