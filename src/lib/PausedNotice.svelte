<script lang="ts">
    // The recipe is paused: told at the top of the recipe, also when it is scrolled, as nothing on the page is updated.
    import {Button, Icon} from "$lib/ui";
    import {toggle_pause_baking} from "$lib/pause";
    import {ui} from "$lib/state.svelte";
</script>

<!-- always there, as screen readers announce what is added to it -->
<div role="status" class="paused-place d-print-none">
    {#if ui.pause_baking}
        <div class="paused-notice" data-testid="PausedNotice">
            <Icon name="pause-circle-fill" />
            <span><strong>The recipe is paused.</strong> Ingredients and output are not computed.</span>
            <Button size="sm" color="primary" onclick={toggle_pause_baking}><Icon name="play-fill" /> Run the recipe</Button>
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
        border-bottom: 2px solid #e08e00;
        color: #3d2a00;
        background-color: #fff3cd;
    }

    .paused-notice span {
        flex: 1 1 12rem;
    }
</style>
