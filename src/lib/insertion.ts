// Where new ingredients go: at the end of the recipe, or at its Interceptor (shown as an orange line).
import type {Ingredient} from "$lib/core/recipe_format";

export const INTERCEPTOR = 'Interceptor';

/** The index of the interceptor, or -1. */
export function interceptor_index(recipe: Ingredient[]): number {
    return recipe.findIndex(ingredient => ingredient.operation === INTERCEPTOR);
}

/** The index of a new ingredient: `index` if given, else that of the interceptor, else the end. */
export function insertion_index(recipe: Ingredient[], index?: number): number {
    const interceptor = interceptor_index(recipe);
    return index ?? (interceptor === -1 ? recipe.length : interceptor);
}

/** E.g., "after #1. Search Models": where an ingredient added at `index` goes. */
export function describe_place(recipe: Ingredient[], index: number): string {
    if (index === 0) {
        return recipe.length === 0 ? 'in the recipe' : 'at the start of the recipe';
    }
    return `after #${index}. ${recipe[index - 1].operation}`;
}
