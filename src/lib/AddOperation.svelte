<script lang="ts">
    // Adds an operation to the recipe (when this component is created): at `index`, or where new ingredients go.
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import Javascript from "$lib/operations/Javascript.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";

    let {operation, index = undefined}: {operation: string, index?: number} = $props();
</script>

{#if Recipe.is_remote_javascript_operation(operation)}
    <Javascript id={undefined} options={undefined} {index} add_to_recipe={true} keybinding={undefined} remote_name={operation} />
{:else if Recipe.is_remote_recipe_operation(operation)}
    <RecipeOperation id={undefined} options={undefined} {index} add_to_recipe={true} keybinding={undefined} remote_name={operation} />
{:else}
    <Operation id={undefined} {operation} {index} add_to_recipe={true} keybinding={undefined}
               default_extra_options={Recipe.operation_default_extra_options(operation)} />
{/if}
