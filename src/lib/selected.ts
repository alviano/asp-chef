// What can be done to many consecutive ingredients, those from `first` to `last`: each function gives another recipe.
// The line of new ingredients (Interceptor) can be among them: it moves with them, and nothing else is done to it.
import type {Ingredient} from "$lib/core/recipe_format";
import {INTERCEPTOR} from "$lib/insertion";
import {RESTORE, STORE} from "$lib/stored";

export const is_ingredient = ({operation}: {operation: string}) => operation !== INTERCEPTOR;

const parts = (recipe: Ingredient[], first: number, last: number) =>
    ({above: recipe.slice(0, first), chosen: recipe.slice(first, last + 1), below: recipe.slice(last + 1)});

/** They go above or below the ingredient at `to`, that is not one of them. */
export function moved(recipe: Ingredient[], first: number, last: number, to: number): Ingredient[] {
    const {above, chosen, below} = parts(recipe, first, last), others = [...above, ...below];
    const index = to < first ? to : to - chosen.length + 1;
    return [...others.slice(0, index), ...chosen, ...others.slice(index)];
}

/** After one of them was dragged, and `recipe` is the order with only that one in its new place: the others go with it. `ids` are in their order. */
export function gathered(recipe: Ingredient[], ids: string[], dragged: string): Ingredient[] {
    const chosen = ids.map(id => recipe.find(ingredient => ingredient.id === id)), is_other = ({id}: Ingredient) => !ids.includes(id);
    const index = recipe.slice(0, recipe.findIndex(({id}) => id === dragged)).filter(is_other).length, others = recipe.filter(is_other);
    return [...others.slice(0, index), ...chosen, ...others.slice(index)];
}

export function removed(recipe: Ingredient[], first: number, last: number): Ingredient[] {
    return recipe.filter((ingredient, index) => index < first || index > last || !is_ingredient(ingredient));
}

/** All of them are skipped, or none if they already are. Options are replaced, never changed in place. */
export function skipped(recipe: Ingredient[], first: number, last: number): Ingredient[] {
    const apply = all_skipped(recipe, first, last);
    return recipe.map((ingredient, index) => index < first || index > last || !is_ingredient(ingredient) ? ingredient
        : {...ingredient, options: {...ingredient.options, apply}});
}

export const all_skipped = (recipe: Ingredient[], first: number, last: number) =>
    recipe.slice(first, last + 1).filter(is_ingredient).every(({options}) => !options.apply);

/** With other ids, but for those that are not in `used`: each Restore still uses the Store that is with it. */
function with_free_ids(ingredients: Ingredient[], used: Iterable<string>, new_id: () => string): Ingredient[] {
    const taken = new Set(used), ids = new Map<string, string>();
    const renamed = ingredients.map(ingredient => {
        const id = typeof ingredient.id === 'string' && ingredient.id !== '' && !taken.has(ingredient.id) ? ingredient.id : new_id();
        taken.add(id);
        ids.set(ingredient.id, id);
        return {id, operation: ingredient.operation, options: structuredClone(ingredient.options)};
    });
    return renamed.map(ingredient => ingredient.operation === RESTORE && ids.has(ingredient.options.store as string) ?
        {...ingredient, options: {...ingredient.options, store: ids.get(ingredient.options.store as string)}} : ingredient);
}

/** The copies are below them. A copy of Restore uses the copy of its Store, if there is one. */
export function duplicated(recipe: Ingredient[], first: number, last: number, new_id: () => string): Ingredient[] {
    return pasted(recipe, last + 1, recipe.slice(first, last + 1), new_id);
}

/** Others are added at `index`. Those that were cut have the ids they had: the ingredients that use them still do. */
export function pasted(recipe: Ingredient[], index: number, ingredients: Ingredient[], new_id: () => string): Ingredient[] {
    const added = with_free_ids(ingredients.filter(is_ingredient), recipe.map(({id}) => id), new_id);
    return [...recipe.slice(0, index), ...added, ...recipe.slice(index)];
}

/**
 * The ingredients `inside` an ingredient Recipe, in its place. They do what it did: a nested recipe that stops does not stop the
 * others, so what is after its stop is skipped.
 */
export function ungrouped(recipe: Ingredient[], index: number, inside: Ingredient[], new_id: () => string): Ingredient[] {
    const {apply, stop, on_error} = recipe[index].options, others = recipe.filter((_, position) => position !== index);
    const parts = with_free_ids(inside.filter(is_ingredient), others.map(({id}) => id), new_id);
    const stopped = parts.findIndex(({options}) => options.stop), end = stopped === -1 ? parts.length - 1 : stopped;
    return [...recipe.slice(0, index), ...parts.map((ingredient, position) => ({...ingredient, options: {
        ...ingredient.options,
        apply: Boolean(apply && ingredient.options.apply && (stop || position <= end)),
        stop: Boolean(stop && position === end),
        ...(on_error === 'continue' && {on_error}),
    }})), ...recipe.slice(index + 1)];
}

/** The same, but the ingredient Recipe is still there, above them and skipped: nothing is done twice. */
export function exploded(recipe: Ingredient[], index: number, inside: Ingredient[], new_id: () => string): Ingredient[] {
    const group = recipe[index], used = {...group, options: {...group.options, apply: true}};
    const parts = inside.map(ingredient => ingredient.id === group.id ? {...ingredient, id: ''} : ingredient);
    return [...recipe.slice(0, index), {...group, options: {...group.options, apply: false, stop: false}},
        ...ungrouped(recipe.with(index, used), index, parts, new_id).slice(index)];
}

/** Whether an ingredient Recipe gives other names to the predicates of its input: its ingredients alone would not. */
export const renames = ({options}: Ingredient) => ((options.predicate_mapping ?? []) as [string, string][]).some(([predicate, source]) => predicate && source && predicate !== source);

/**
 * One ingredient Recipe in their place; `url_of` gives its link. If the recipe stops at one of them, it stops at the new one:
 * a nested recipe that stops does not stop the others.
 */
export function grouped(recipe: Ingredient[], first: number, last: number, group: Ingredient, url_of: (ingredients: Ingredient[]) => string): Ingredient[] {
    const {above, chosen, below} = parts(stop_above_line(recipe), first, last), inside = chosen.filter(is_ingredient);
    const stop = chosen.some(({options}) => options.stop), end = inside.length - 1;
    // at the last one it is not needed inside: "Go on" is then enough
    const nested = inside.map((ingredient, index) => index === end ? {...ingredient, options: {...ingredient.options, stop: false}} : ingredient);
    return [...above, {...group, options: {...group.options, stop, url: url_of(nested)}},
        ...chosen.filter(ingredient => !is_ingredient(ingredient)), ...below];
}

/** If the recipe stops at the line of new ingredients, it stops at the ingredient above it: the same. */
function stop_above_line(recipe: Ingredient[]): Ingredient[] {
    const line = recipe.findIndex(ingredient => !is_ingredient(ingredient));
    if (line < 1 || !recipe[line].options.stop) {
        return recipe;
    }
    return recipe.map((ingredient, index) => index === line || index === line - 1 ?
        {...ingredient, options: {...ingredient.options, stop: index !== line}} : ingredient);
}

/** The positions of the ingredients Restore, not among them, that use the models of a Store that is. */
export function restores_outside(recipe: Ingredient[], first: number, last: number): number[] {
    const stores = new Set(recipe.slice(first, last + 1).filter(({operation}) => operation === STORE).map(({id}) => id));
    return recipe.flatMap(({operation, options}, index) => (index < first || index > last) && operation === RESTORE && stores.has(options.store as string) ? [index] : []);
}
