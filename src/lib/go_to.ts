import {show_part} from "$lib/phone.svelte";
import {tick} from "svelte";

/** Scroll the recipe to the ingredient at `index` (also one that was just added). */
export async function go_to_ingredient(index: number) {
    await show_part('recipe');
    await tick();
    document.getElementById('recipe_ingredients')?.children[index]?.scrollIntoView({behavior: 'smooth', block: 'center'});
}
