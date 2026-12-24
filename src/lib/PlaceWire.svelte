<script lang="ts">
    // The dashed line from Input or Output, at the side, to its place on the page of the recipe.
    import type {Panel} from "$lib/places.svelte";
    import Wire from "$lib/Wire.svelte";

    let {panel}: {panel: Panel} = $props();

    // from the title of the panel (that may be scrolled away)
    const from = () => document.querySelector(`.io-column [data-panel="${panel}"]`)?.parentElement.getBoundingClientRect();
</script>

<Wire {from} from_top={24} to={() => document.querySelector(`[data-place-line="${panel}"]`)} side="right" space={panel === 'input' ? 4 : 8}
      color="var(--color-info)" name="Place-{panel}" />
