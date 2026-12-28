// Whether Shift is held: the buttons to remove the ingredients, and to clear the input, are shown (see ShiftBin.svelte).
export const shift = $state({
    down: false,        // the bar under the pointer has the button
    everywhere: false,  // all of them
});

const HOLD = 400;   // ms: in a field, capital letters must not make all the buttons flash
let timeout: ReturnType<typeof setTimeout> | undefined;

const is_field = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable ||
    target.matches('textarea, select, input:not([type=checkbox], [type=radio], [type=button])'));

export function release_shift() {
    clearTimeout(timeout);
    shift.down = shift.everywhere = false;
}

/** For each key pressed or released in the page. */
export function read_shift(event: KeyboardEvent) {
    if (!event.shiftKey) {
        release_shift();
        return;
    }
    shift.down = true;
    if (event.type !== 'keydown' || event.repeat) {
        return;
    }
    clearTimeout(timeout);
    if (!is_field(event.target)) {
        shift.everywhere = true;
    } else if (event.key === 'Shift') {
        timeout = setTimeout(() => { shift.everywhere = true; }, HOLD);
    } else {
        shift.everywhere = false;   // it is typing, or selecting text
    }
}
