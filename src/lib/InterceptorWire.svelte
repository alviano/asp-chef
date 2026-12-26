<script lang="ts">
    // The dashed line from "Find an operation" (or the operation under the pointer) to the Interceptor of the recipe.
    import {describe_place} from "$lib/insertion";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import Wire from "$lib/Wire.svelte";

    let {index}: {index: number} = $props();

    function from() {
        // a recent operation is twice in the list
        const operations = ui.hovered_operation
            ? [...document.querySelectorAll(`.operations-column [data-operation="${CSS.escape(ui.hovered_operation)}"]`)] : [];
        const operation = operations.find(element => element.matches(':hover, :focus')) ?? operations[0];
        return (operation || document.getElementById('OperationsDetail-search'))?.getBoundingClientRect();
    }
</script>

<Wire {from} to={() => document.querySelector('[data-testid="Interceptor"]')} side="left" space={6} color="var(--color-warning)"
      color_soft="var(--color-warning-soft)" pill="New ingredients go {describe_place($recipe, index)}" name="Interceptor" />
