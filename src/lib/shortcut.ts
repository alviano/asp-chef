// Ctrl K (⌘ K on a Mac): adds an ingredient, or runs a command.
import {browser} from '$app/env';

const mac = browser && /Mac|iPhone|iPad/.test(navigator.platform);

export const SHORTCUT = mac ? '⌘ K' : 'Ctrl K';

export function is_shortcut(event: KeyboardEvent): boolean {
    const ctrl = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    return ctrl && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k';
}
