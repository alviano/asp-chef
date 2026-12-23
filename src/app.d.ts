// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
// and what to do when importing types
declare global {
namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    // interface Platform {}
}
}

// events of svelte-dnd-action, used as an attachment (fromAction): its types are for `use:dndzone` only
declare module 'svelte/elements' {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the same parameters as the original
    interface HTMLAttributes<T> {
        onconsider?: (event: CustomEvent<import('svelte-dnd-action').DndEvent<any>>) => void;
        onfinalize?: (event: CustomEvent<import('svelte-dnd-action').DndEvent<any>>) => void;
    }
}
export {};
