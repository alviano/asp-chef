<script lang="ts">
    // A panel at a side of the window, as sveltestrap's Offcanvas (no backdrop: the page stays usable)
    import type {Snippet} from "svelte";
    import {fly} from "svelte/transition";
    import {portal} from "./portal";

    interface Props {
        isOpen?: boolean;
        header?: string;
        placement?: 'top' | 'bottom' | 'start' | 'end';
        toggle?: () => void;
        class?: string;
        children?: Snippet;
        [key: string]: unknown;
    }

    let {isOpen = false, header = '', placement = 'bottom', toggle = undefined, class: className = '', children}: Props
        = $props();

    // full class names, so that Tailwind finds them
    const PLACEMENTS = {
        top: 'top-0 inset-x-0 h-[30vh] border-b', bottom: 'bottom-0 inset-x-0 h-[30vh] border-t',
        start: 'left-0 inset-y-0 w-96 border-r', end: 'right-0 inset-y-0 w-96 border-l',
    };
    const FLY = {top: {y: -200}, bottom: {y: 200}, start: {x: -400}, end: {x: 400}};
</script>

{#if isOpen}
    <div {@attach portal} transition:fly={FLY[placement]} role="dialog" aria-label={header}
         class={['offcanvas fixed z-[1045] flex flex-col bg-base-100 border-base-300 shadow-lg', PLACEMENTS[placement], className]}>
        <!-- header and body with Bootstrap's paddings -->
        <div class="d-flex justify-content-between align-items-center p-3">
            <h5 class="mb-0">{header}</h5>
            {#if toggle}
                <button type="button" class="btn-close" aria-label="Close" onclick={toggle}><i class="bi bi-x-lg"></i></button>
            {/if}
        </div>
        <div class="grow overflow-y-auto p-3">{@render children?.()}</div>
    </div>
{/if}
