<script lang="ts">
    // Buttons that go where an error is: the line in the editor of this ingredient, of one above, or of the input.
    import {show_error} from "$lib/error_marks.svelte";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {Button} from "$lib/ui";

    let {error, index = undefined}: {error: unknown, index?: number} = $props();

    // one for each line
    const places = $derived(Recipe.places_of_error(error).filter((place, i, all) =>
        all.findIndex(other => other.index === place.index && other.text === place.text && other.line === place.line) === i));
</script>

{#if places.length > 0 && !ui.readonly_ingredients}
    <div class="mt-2 flex flex-wrap gap-2" data-testid="ErrorPlaces">
        {#each places.slice(0, 5) as place, i (i)}
            <Button size="sm" outline onclick={() => show_error(place)}>
                Go to {place.index === index && index !== undefined ? '' : `${place.name || `#${place.index + 1}`}, `}line {place.line}
            </Button>
        {/each}
    </div>
{/if}
