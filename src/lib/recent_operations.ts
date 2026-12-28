// The last operations added to a recipe, in this browser: they are at the top of the list.
import {INTERCEPTOR} from "$lib/insertion";
import {settings} from "$lib/state.svelte";

const MAX = 5;

/** What was saved can be anything. */
export function valid_recent(value: unknown): string[] {
    return Array.isArray(value) ? [...new Set(value.filter(name => typeof name === 'string'))].slice(0, MAX) : [];
}

export function remember_operation(operation: string) {
    if (operation !== INTERCEPTOR) {    // it only tells where the others go
        settings.recent_operations = valid_recent([operation, ...valid_recent(settings.recent_operations)]);
    }
}
