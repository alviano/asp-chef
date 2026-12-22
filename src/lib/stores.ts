import { writable } from 'svelte/store';

// The recipe: replaced as a whole by the Recipe class (see recipe.ts), never proxied, as options are sent to web workers.
// Any other shared state is in $lib/state.svelte.
export const recipe = writable([]);
