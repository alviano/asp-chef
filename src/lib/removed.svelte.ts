// The ingredients just removed by the user, the last one at the end: they can be put back (see RemovedNotice.svelte).
import type {Ingredient} from "$lib/core/recipe_format";

interface Removed {
    ingredient: Ingredient;     // a copy
    index: number;
    previous: string | undefined;   // the ingredients (ids) that were above and below it
    next: string | undefined;
}

/** An object, as who imports a variable cannot change it. */
export const removed = $state({list: [] as Removed[]});

export function remember_removed(recipe: Ingredient[], index: number) {
    removed.list.push({ingredient: JSON.parse(JSON.stringify(recipe[index])), index,
        previous: recipe[index - 1]?.id, next: recipe[index + 1]?.id});
}

/** The last removed ingredient, with its place in the recipe as it is now: it may have changed. */
export function take_removed(recipe: Ingredient[]): {ingredient: Ingredient, index: number} | undefined {
    const last = removed.list.pop();
    if (last === undefined) {
        return undefined;
    }
    const next = recipe.findIndex(({id}) => id === last.next);
    const previous = recipe.findIndex(({id}) => id === last.previous);
    const index = next >= 0 ? next : previous >= 0 ? previous + 1 : Math.min(last.index, recipe.length);
    return {ingredient: $state.snapshot(last.ingredient) as Ingredient, index};
}

export function forget_removed() {
    removed.list = [];
}
