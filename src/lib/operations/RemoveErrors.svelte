<script module>
    import {Option, Recipe} from "$lib/recipe";

    const operation = "Remove Errors";
    export const default_extra_options = {
        filter: Option("", "Regex pattern to filter error messages (if matched, error is NOT removed)", "string"),
    };

    Recipe.register_operation_type(operation, async (input, options) => {
        return input.filter(part =>
            part.length !== 1 ||
            !String(part[0].str).startsWith('Error: ') ||
            !String(part[0].str).match(new RegExp(options.filter, 'i'))
        );
    });
</script>

<script>
    import Operation from "$lib/Operation.svelte";
    import {Input} from "@sveltestrap/sveltestrap";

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
    <Input type="search"
           bind:value={options.filter}
           placeholder="filter..."
           oninput={edit}
    />
</Operation>