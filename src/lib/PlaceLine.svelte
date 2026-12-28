<script lang="ts">
    // Where Input or Output is on the page of the recipe, if in the editor it is elsewhere. Wire joins it to the panel.
    import {move_to, NAMES, type Panel} from "$lib/places.svelte";
    import PlaceGrip from "$lib/PlaceGrip.svelte";
    import {Icon} from "$lib/ui";

    let {panel}: {panel: Panel} = $props();
</script>

<div class="place-line" data-place-line={panel} data-testid="PlaceLine-{panel}">
    <button type="button" class="place-remove" title="On the page, {NAMES[panel]} goes back to its usual place"
            aria-label="Remove the line of {NAMES[panel]}" onclick={() => move_to(panel, undefined)}><Icon name="x-lg" /></button>
    <PlaceGrip {panel} />
    <span class="dashes"></span>
    <span class="place-text" title={panel === 'input' ? 'Only its place changes: the data still enters at the start of the recipe' :
        'Only its place changes: it is still the final result of the recipe'}>On the page, {NAMES[panel]} is here</span>
    <span class="dashes"></span>
</div>

<style>
    .place-line {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-height: 2rem;
        font-size: 0.8125rem;
        color: var(--color-info);
    }

    .place-text {
        font-weight: 500;
    }

    .dashes {
        flex: 1;
        height: 2px;
        background: repeating-linear-gradient(90deg, var(--color-info) 0 7px, transparent 7px 12px);
    }

    .place-remove {
        width: 1.625rem;
        height: 1.625rem;
        border-radius: var(--radius-field);
        cursor: pointer;
    }

    .place-remove:hover {
        background-color: var(--color-info-soft);
    }
</style>
