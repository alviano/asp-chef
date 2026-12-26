<script lang="ts">
    // The recipe is paused: told at the top of the recipe, also when it is scrolled, as nothing on the page is updated.
    import {Button, Icon} from "$lib/ui";
    import {toggle_pause_baking} from "$lib/pause";
    import {ui} from "$lib/state.svelte";

    let {page_view}: {page_view: boolean} = $props();   // the bar of the page is over the notice, with its own button
</script>

<!-- always there, as screen readers announce what is added to it -->
<div role="status" class="paused-place d-print-none">
    {#if ui.pause_baking}
        <div class={['paused-notice', page_view && 'paused-page']} data-testid="PausedNotice">
            <Icon name="pause-circle-fill" />
            <span><strong>The recipe is paused.</strong> Ingredients and output are not computed.</span>
            {#if !page_view}
                <Button size="sm" color="primary" onclick={toggle_pause_baking}><Icon name="play-fill" /> Run the recipe</Button>
            {/if}
        </div>
    {/if}
</div>

<style>
    .paused-place {
        position: sticky;
        top: 0;
        z-index: 5;
    }

    .paused-notice {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.375rem 0.75rem;
        padding: 0.5rem 0.75rem;
        border-bottom: 2px solid var(--color-warning);
        color: var(--color-base-content);
        background-color: var(--color-warning-soft);
    }

    .paused-page {
        min-height: 3.125rem;
        padding-right: 14rem;
    }

    .paused-notice span {
        flex: 1 1 12rem;
    }
</style>
