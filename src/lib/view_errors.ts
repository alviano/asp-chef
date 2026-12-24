import { onDestroy } from 'svelte';
import { Recipe } from '$lib/recipe';

/**
 * A function to report an error in what a component shows for the ingredient at `index`: on the ingredient, as for the
 * errors of operations. To be called while the component is initialized; after it is destroyed (e.g., because the input
 * changed) errors are ignored: they are about something no longer shown.
 */
export function view_errors(index: () => number): (error: unknown) => void {
    let destroyed = false;
    onDestroy(() => {
        destroyed = true;
    });
    return (error) => {
        if (!destroyed) {
            Recipe.set_errors_at_index(index(), String(error));
        }
    };
}
