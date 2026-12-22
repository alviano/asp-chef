<script module>
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    const operation = "Input Union";
    export const default_extra_options = {
    };

    Recipe.register_operation_type(operation, async (input) => {
        try {
            const program = input.flatMap(part => part)
                .map(atom => atom.str + '.').join('\n')
            const consequences = await Utils.search_model(program);
            return [Utils.parse_atoms(consequences)];
        } catch (error) {
            return [[{str: error}]];
        }
    });
</script>

<script>
    import Operation from "$lib/Operation.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
</Operation>
