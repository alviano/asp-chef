<script module>
    // the logic of the operation is in LuaString@-terms.logic.ts
    import * as logic from "./LuaString@-terms.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";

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

    const fields = [
        {key: 'encode_predicate', label: 'Predicate', help: "Wraps the encoded definitions", placeholder: 'encode predicate', testid: 'LuaString@-terms-encode-predicate'},
        {key: 'prefix', label: 'Prefix', help: "The names of the @-terms start with it", placeholder: 'string_', testid: 'LuaString@-terms-prefix'},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
