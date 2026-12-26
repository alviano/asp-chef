import { Recipe } from '$lib/recipe';
import { ui } from '$lib/state.svelte';

/** Pause the baking of the recipe, or run it again. */
export function toggle_pause_baking() {
    ui.pause_baking = !ui.pause_baking;
    ui.errors_at_index.length = 0;
    Recipe.invalidate_cached_output(0);
}
