import {is_phone} from "$lib/phone.svelte";
import {Recipe} from "$lib/recipe";
import {select_range} from "$lib/selection.svelte";
import {Utils} from "$lib/utils";
import {tick} from "svelte";

/** The ingredients of the ingredient Recipe at `index` take its place, and are selected. */
export const ungroup = (index: number) => open_group(index, id => Recipe.ungroup(id), "This Recipe cannot be ungrouped", 0);

/** They are added below it, that is skipped, and are selected. */
export const explode = (index: number) => open_group(index, id => Recipe.explode(id), "This Recipe cannot be exploded", 1);

/** `kept`: how many ingredients are still in the place of the Recipe. */
async function open_group(index: number, open: (id: string) => Promise<number>, problem: string, kept: 0 | 1) {
    const id = Recipe.id_of_ingredient(index), before = Recipe.number_of_ingredients;
    let how_many: number;
    try {
        how_many = await open(id);
    } catch (error) {
        Utils.snackbar(problem, {body: String(error instanceof Error ? error.message : error), color: 'warning'});
        return;
    }
    await tick();
    if (!is_phone() && Recipe.number_of_ingredients === before + how_many - 1 + kept) {
        (document.activeElement as HTMLElement | null)?.blur();     // the keys are for the ingredients
        select_range(index + kept, index + kept + how_many - 1);
    }
}
