import { onDestroy, untrack } from 'svelte';
import { ClingoFailure } from '$lib/core/clingo_errors';
import { Recipe } from '$lib/recipe';
import { ui } from '$lib/state.svelte';

/**
 * A function to report an error in what a component shows for the ingredient at `index`: on the ingredient, as for the
 * errors of operations. To be called while the component is initialized; the component draws once: the error lasts as
 * long as the component, also if the recipe runs again with the same input (a run clears the errors, but what is shown
 * does not change). After the component is destroyed (e.g., because the input changed) errors are ignored.
 */
export function view_errors(index: () => number): (error: unknown) => void {
    let shown: unknown = $state.raw();
    let destroyed = false;
    $effect(() => {
        const position = index();
        if (shown !== undefined && ui.errors_at_index[position] === undefined) {
            const error = shown as string;
            untrack(() => Recipe.set_errors_at_index(position, error));
        }
    });
    onDestroy(() => {
        destroyed = true;
        if (shown !== undefined && ui.errors_at_index[index()] === shown) {
            Recipe.set_errors_at_index(index(), undefined);
        }
    });
    return (error) => {
        if (!destroyed) {
            shown = error instanceof ClingoFailure ? error : String(error);     // it knows where the error is
            Recipe.set_errors_at_index(index(), shown as string);
        }
    };
}
