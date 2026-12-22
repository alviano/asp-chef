// Typed re-exports of dumbo-svelte: its generated declarations type the `keydown` store as Writable<never[]> and the
// `value` of Tooltip as null. Once they are fixed in dumbo-svelte, import from it directly and remove this module.
import {keydown as dumbo_keydown, Tooltip as DumboTooltip} from 'dumbo-svelte';
import type {Component, Snippet} from 'svelte';
import type {Writable} from 'svelte/store';

// [id of the listener, callback]; the event has `uKey`, the key in uppercase (set by Keybindings of dumbo-svelte)
export type KeydownListener = [string, (event: KeyboardEvent & {uKey: string}) => unknown];

export const keydown = dumbo_keydown as unknown as Writable<KeydownListener[]>;

export const Tooltip = DumboTooltip as unknown as Component<{
    value?: string;
    placement?: string;
    children?: Snippet;
}>;
