<script module>
    // the logic of the operation is in UnregisterJavascript.logic.ts
    import * as logic from "./UnregisterJavascript.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {track} from "$lib/track";
    import {Recipe} from "$lib/recipe";
    import {untrack} from "svelte";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {Utils} from "$lib/utils";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let filter = $state.raw('');
    let operations = $state.raw();

    function get_operations() {
        operations = Recipe.operations(filter).filter(operation => Recipe.is_remote_javascript_operation(operation));
    }

    function unregister(operation) {
        Recipe.unregister_remote_javascript_operation(operation);
        get_operations();
    }

    async function unregister_all() {
        await Utils.confirm({
            message: `Unregister ${operations.length} operations?`,
            onconfirm: () => {
                operations.forEach((operation, index) => {
                    Recipe.unregister_remote_javascript_operation(operation, index === operations.length - 1);
                    Utils.snackbar("Unregistered " + operation, {color: 'success'});
                });
                get_operations();
            }
        });
    }
    $effect.pre(() => {
        track(filter);  // dependencies of the legacy `$:` statement
        untrack(() => {
            get_operations();
        });
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 7em;">Filter</InputGroupText>
        <Input type="search"
               bind:value={filter}
               placeholder="&amp;js-..."
        />
    </InputGroup>
    {#snippet output()}
        <div >
            {#each operations as operation (operation)}
                <InputGroup>
                    <Input readonly value={operation} />
                    <Button onclick={() => unregister(operation)}>Unregister</Button>
                </InputGroup>
            {/each}
            <Button block color="danger" disabled={operations.length === 0} onclick={unregister_all}>Unregister all</Button>
        </div>
    {/snippet}
</Operation>
