<script lang="ts">
    // Moves Input or Output in the recipe: by dragging, or with the arrows.
    import {move_with_keys, NAMES, start_drag, type Panel} from "$lib/places.svelte";
    import {Icon} from "$lib/ui";

    // `named` in the title of the panel: the name is dragged, too
    let {panel, named = false}: {panel: Panel, named?: boolean} = $props();
</script>

<button type="button" class="place-grip" data-grip={panel} title="Drag to move" aria-label="Move {NAMES[panel]} (arrows up and down)"
        onpointerdown={(event) => start_drag(panel, event)} onkeydown={(event) => move_with_keys(panel, event)}>
    <Icon name="grip-vertical" />
    {#if named}<span class="place-name">{NAMES[panel]}</span>{/if}
</button>

<style>
    .place-grip {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0 0.375rem 0 0.25rem;
        height: 1.625rem;
        border-radius: var(--radius-field);
        font-size: 0.8125rem;
        touch-action: none;
        cursor: move;
    }

    .place-name {
        font-size: 0.875rem;
        font-weight: 600;
    }

    .place-grip:hover {
        background-color: var(--color-hover);
    }
</style>
