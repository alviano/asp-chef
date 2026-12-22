<script module>
    import {Recipe} from "$lib/recipe";

    const operation = "Operations";
    export const default_extra_options = {
    };

    Recipe.register_operation_type(operation, async (input) => {
        return input;
    });
</script>

<script>
    import Operation from "$lib/Operation.svelte";
    import OperationsList from "$lib/operations/+OperationsList.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <OperationsList  {index} style="height: 50vh; overflow-y: scroll" />
    {/snippet}
</Operation>
