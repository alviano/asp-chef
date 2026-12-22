<script module>
    import {Recipe} from "$lib/recipe";
    import _ from 'lodash';

    const operation = "Reverse Models";
    export const default_extra_options = {
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input) => {
        return _.reverse(input);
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