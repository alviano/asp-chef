<script module>
    // the logic of the operation is in Operations.logic.ts
    import * as logic from "./Operations.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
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
