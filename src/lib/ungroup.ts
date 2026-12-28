import {is_phone} from "$lib/phone.svelte";
import {Recipe} from "$lib/recipe";
import {select_range} from "$lib/selection.svelte";
import {Utils} from "$lib/utils";
import {tick} from "svelte";

/** The ingredients of the ingredient Recipe at `index` take its place, and are selected. */
export async function ungroup(index: number) {
    const id = Recipe.id_of_ingredient(index), before = Recipe.number_of_ingredients;
    let how_many: number;
    try {
        how_many = await Recipe.ungroup(id);
    } catch (error) {
        Utils.snackbar("This Recipe cannot be ungrouped", {body: String(error instanceof Error ? error.message : error), color: 'warning'});
        return;
    }
    await tick();
    if (!is_phone() && Recipe.number_of_ingredients === before + how_many - 1) {
        (document.activeElement as HTMLElement | null)?.blur();     // the button is not there anymore
        select_range(index, index + how_many - 1);
    }
}
