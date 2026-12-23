<script module>
    // the logic of the operation is in Filter.logic.ts
    import * as logic from "./Filter.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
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
