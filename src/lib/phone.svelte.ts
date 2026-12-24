// On a narrow screen the editor shows one part at a time (see PhoneBar.svelte); this is not saved in the link.
import {tick} from "svelte";
import {MediaQuery} from "svelte/reactivity";

export type Part = 'input' | 'recipe' | 'output';

const narrow = new MediaQuery('(max-width: 48rem)', false);

export const phone = $state({part: 'recipe' as Part});

export const is_phone = () => narrow.current;

/** Shows a part of the editor (on a wide screen they are all visible), ready to scroll or to have the focus. */
export async function show_part(part: Part) {
    phone.part = part;
    await tick();
}
