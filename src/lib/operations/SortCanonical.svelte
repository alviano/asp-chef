<script module>
    import {Recipe} from "$lib/recipe";
    import _ from 'lodash';

    const operation = "Sort Canonical";
    export const default_extra_options = {
    };

    Recipe.register_operation_type(operation, async (input) => {
        return input.map(model => _.sortBy(model, atom => atom.str));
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
