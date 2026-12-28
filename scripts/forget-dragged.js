// svelte-dnd-action (0.9.82) remembers every element that could be dragged, also after it is removed from the page: every
// ingredient removed from the recipe stayed in memory. The table is only read and written by element: a WeakMap is the same.
export const REMEMBERS = 'elToIdx = new Map()';

/** @returns {import('vite').Plugin} */
export function forget_dragged() {
    return {
        name: 'forget-dragged',
        apply: 'build',
        transform(code, id) {
            if (id.includes('svelte-dnd-action') && code.includes(REMEMBERS)) {
                return { code: code.replace(REMEMBERS, 'elToIdx = new WeakMap()'), map: null };
            }
        },
    };
}
