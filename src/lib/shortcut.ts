// Ctrl K (⌘ K on a Mac): adds an ingredient, or runs a command.
import {browser} from '$app/env';

const mac = browser && /Mac|iPhone|iPad/.test(navigator.platform);

export const SHORTCUT = mac ? '⌘ K' : 'Ctrl K';

export function is_shortcut(event: KeyboardEvent): boolean {
    const ctrl = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    return ctrl && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k';
}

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
