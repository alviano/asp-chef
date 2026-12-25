import { leave_for_other_version } from '$lib/other_version';

export const ssr = false;

/** @type {import('./$types').LayoutLoad} */
export async function load({ route }) {
    if (['/', '/open', '/safe-open', '/headless'].includes(route.id ?? '') && leave_for_other_version(route.id ?? '')) {
        await new Promise(() => { /* never: the browser is opening the other app, nothing of this one is shown */ });
    }
}
