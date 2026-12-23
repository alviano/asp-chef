<script lang="ts">
    import type {Snippet} from "svelte";

    let {toggle = undefined, class: className = '', children}:
        {toggle?: () => void, class?: string, children?: Snippet} = $props();
</script>

<div class={['d-flex justify-content-between align-items-center pb-2 mb-2 border-b border-base-300', className]}>
    <h5 class="mb-0">{@render children?.()}</h5>
    {#if toggle}
        <button type="button" class="btn-close" aria-label="Close" onclick={toggle}><i class="bi bi-x-lg"></i></button>
    {/if}
</div>
