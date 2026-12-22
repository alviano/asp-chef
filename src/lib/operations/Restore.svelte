<script module>
    import {Option, Recipe} from "$lib/recipe";

    const operation = "Restore";
    export const default_extra_options = {
        store: Option('', "Name of the storage to restore models from", "string"),
        echo: Option(false, "Include the current input models in the output (concatenated)", "boolean"),
    };

    Recipe.register_operation_type(operation, async (input, options, index) => {
        try {
            let restored = Recipe.restore(options.store);
            return options.echo ?
                input.flatMap(part => restored.map(restored_part => [...part, ...restored_part])) :
                restored;
        } catch (error) {
            Recipe.set_errors_at_index(index, error, []);
            return [];
        }
    });
</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Store</InputGroupText>
        <Input bind:value={options.store} oninput={edit} data-testid="Restore-store" />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
    </InputGroup>
</Operation>
