<script module>
    import {Option, Recipe} from "$lib/recipe";

    const operation = "Filter";
    export const default_extra_options = {
        pattern: Option('', "Regex pattern to filter atoms (case-insensitive)", "string"),
    };

    Recipe.register_operation_type(operation, async (input, options) => {
        return input.map(part => {
            return part.filter(atom => atom.str.match(new RegExp(options.pattern, 'i')) );
        });
    });
</script>

<script>
    import {Input} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";

    let {id, options = $bindable(), index, add_to_recipe, keybinding} = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Input type="search"
           bind:value="{options.pattern}"
           placeholder="Filter..."
           oninput={edit}
    />
</Operation>
