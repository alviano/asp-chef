import { Recipe } from '$lib/recipe';
import { ui } from '$lib/state.svelte';

/** Pause the baking of the recipe, or run it again. */
export function toggle_pause_baking() {
    ui.pause_baking = !ui.pause_baking;
    ui.errors_at_index.length = 0;
    ui.warnings_at_index.length = 0;
    ui.input_error = undefined;
    ui.stopped_at = undefined;
    Recipe.invalidate_cached_output(0);
}
