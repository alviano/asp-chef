<script lang="ts">
    import type {Snippet} from "svelte";
    import {slide} from "svelte/transition";

    let {isOpen = false, class: className = '', children, ...rest}:
        {isOpen?: boolean, class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

{#if isOpen}
    <div transition:slide={{duration: 200}} class={className} {...rest}>{@render children?.()}</div>
{/if}
