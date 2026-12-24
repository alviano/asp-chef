<script lang="ts">
    // The dashed line from Input or Output, at the side, to its place on the page of the recipe.
    import {NAMES, position_of, type Panel} from "$lib/places.svelte";
    import {recipe} from "$lib/stores";
    import Wire from "$lib/Wire.svelte";

    let {panel}: {panel: Panel} = $props();

    const position = $derived(position_of(panel, $recipe));

    // from the title of the panel (that may be scrolled away)
    const from = () => document.querySelector(`.io-column [data-panel="${panel}"]`)?.parentElement.getBoundingClientRect();
</script>

<Wire {from} from_top={24} to={() => document.querySelector(`[data-place-line="${panel}"]`)} side="right" space={panel === 'input' ? 4 : 8}
      color="var(--color-info)" color_soft="var(--color-info-soft)"
      pill="{NAMES[panel]} is {position ? `after #${position}` : 'at the start'}" name="Place-{panel}" />
