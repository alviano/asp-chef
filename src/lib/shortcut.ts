// Ctrl K (⌘ K on a Mac): adds an ingredient after the one in use, or runs a command. Ctrl J: adds it above.
// As J and K, that go to the ingredient above and below.
import {browser} from '$app/env';

const mac = browser && /Mac|iPhone|iPad/.test(navigator.platform);

export const SHORTCUT = mac ? '⌘ K' : 'Ctrl K';
export const SHORTCUT_ABOVE = mac ? '⌘ J' : 'Ctrl J';

export function is_shortcut(event: KeyboardEvent, letter: 'j' | 'k' = 'k'): boolean {
    const ctrl = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    return ctrl && !event.altKey && !event.shiftKey && event.key.toLowerCase() === letter;
}

// moves the selected ingredient (see SelectionKeys.svelte)
export const MOVE = mac ? '⇧ ⌘ ↑, ⇧ ⌘ ↓' : 'Ctrl Shift ↑, Ctrl Shift ↓';
export const MOVE_BRIEF = mac ? '⇧ ⌘ ↑↓' : 'Ctrl Shift ↑↓';

/** Up (-1) or down (1). */
export function move_step(event: KeyboardEvent): -1 | 1 | undefined {
    const ctrl = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    return ctrl && event.shiftKey && !event.altKey ? ({ArrowUp: -1, ArrowDown: 1} as const)[event.key as 'ArrowUp' | 'ArrowDown'] : undefined;
}

// the clipboard, with ingredients (see SelectionKeys.svelte)
export const [COPY, CUT, PASTE] = ['C', 'X', 'V'].map(key => mac ? `⌘ ${key}` : `Ctrl ${key}`);

// of the ingredients (see UndoNotice.svelte)
export const UNDO = mac ? '⌘ Z' : 'Ctrl Z';
export const REDO = mac ? '⇧ ⌘ Z' : 'Ctrl Shift Z';

/** Also Ctrl Y, where there is no ⌘. */
export function undo_or_redo(event: KeyboardEvent): 'undo' | 'redo' | undefined {
    const ctrl = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    const key = event.key.toLowerCase();
    if (!ctrl || event.altKey) {
        return undefined;
    }
    return key === 'z' ? (event.shiftKey ? 'redo' : 'undo') : key === 'y' && !mac && !event.shiftKey ? 'redo' : undefined;
}
