<script lang="ts">
    // A modal dialog, as sveltestrap's Modal: open while `isOpen`; `toggle` is called to close it (Escape, backdrop)
    import type {Snippet} from "svelte";
    import {portal} from "./portal";

    interface Props {
        isOpen?: boolean;
        toggle?: () => void;
        size?: 'sm' | 'lg' | 'xl' | string;
        class?: string;
        children?: Snippet;
    }

    let {isOpen = false, toggle = undefined, size = undefined, class: className = '', children}: Props = $props();

    // full class names, so that Tailwind finds them
    const SIZES = {sm: 'max-w-sm', lg: 'max-w-4xl', xl: 'max-w-6xl'};

    function onkeydown(event: KeyboardEvent) {
        if (isOpen && event.key === 'Escape') {
            event.preventDefault();
            toggle?.();
        }
    }
</script>

<svelte:window {onkeydown} />

{#if isOpen}
    <dialog open {@attach portal} class="modal">
        <div class={['modal-box', SIZES[size] ?? 'max-w-lg', className]}>
            {@render children?.()}
        </div>
        <button type="button" class="modal-backdrop" aria-label="Close" onclick={() => toggle?.()}></button>
    </dialog>
{/if}
