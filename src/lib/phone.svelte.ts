// What depends on the screen; nothing of it is saved in the link.
// On a phone the editor shows one part at a time (see PhoneBar.svelte). On a tablet held upright, or in a narrow window, there is no
// room for three columns: the list of operations is hidden, and the button to add ingredients is in the top bar.
import {consts} from "$lib/consts";
import {settings} from "$lib/state.svelte";
import {tick} from "svelte";
import {MediaQuery} from "svelte/reactivity";

export type Part = 'input' | 'recipe' | 'output';

const narrow = new MediaQuery('(max-width: 48rem)', false);

// also the largest tablets, but only upright: a window of the same width is enough for the list
const narrow_columns = new MediaQuery('(max-width: 60rem), ((max-width: 66rem) and (orientation: portrait))', false);
// a tablet can have both: any of them counts
const mouse = new MediaQuery('(any-pointer: fine)', true);

export const phone = $state({part: 'recipe' as Part});

export const is_phone = () => narrow.current;
export const is_tablet = () => narrow_columns.current && !narrow.current;
/** If not, probably there is no keyboard either. */
export const has_mouse = () => mouse.current;

/** The columns at the sides: on a tablet they have their own widths, and the list of operations is shown only on request. */
class Columns {
    /** On a tablet, until the page is closed. */
    tablet_operations = $state(false);

    get operations_width() { return is_tablet() ? settings.tablet_operations_width : settings.operations_panel_width; }
    set operations_width(value: number) { settings[is_tablet() ? 'tablet_operations_width' : 'operations_panel_width'] = value; }
    get io_width() { return is_tablet() ? settings.tablet_io_width : settings.io_panel_width; }
    set io_width(value: number) { settings[is_tablet() ? 'tablet_io_width' : 'io_panel_width'] = value; }
    get usual_operations_width() { return is_tablet() ? consts.TABLET_OPERATIONS_DEFAULT_VALUE : consts.OPERATIONS_PANEL_DEFAULT_VALUE; }
    get usual_io_width() { return is_tablet() ? consts.TABLET_IO_DEFAULT_VALUE : consts.IO_PANEL_DEFAULT_VALUE; }
}

export const columns = new Columns();

/** Shows a part of the editor (on a wide screen they are all visible), ready to scroll or to have the focus. */
export async function show_part(part: Part) {
    phone.part = part;
    await tick();
}
