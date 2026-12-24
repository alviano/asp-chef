<script lang="ts">
    // Moves Input or Output in the recipe: by dragging, or with the arrows.
    import {move_with_keys, NAMES, start_drag, type Panel} from "$lib/places.svelte";
    import {Icon} from "$lib/ui";

    let {panel}: {panel: Panel} = $props();
</script>

<button type="button" class="place-grip" data-grip={panel} title="Drag to move" aria-label="Move {NAMES[panel]} (arrows up and down)"
        onpointerdown={(event) => start_drag(panel, event)} onkeydown={(event) => move_with_keys(panel, event)}>
    <Icon name="grip-vertical" />
</button>

<style>
    .place-grip {
        width: 1.5rem;
        height: 1.625rem;
        border-radius: var(--radius-field);
        font-size: 0.8125rem;
        touch-action: none;
        cursor: grab;
    }

    .place-grip:hover {
        background-color: var(--color-hover);
    }
</style>
