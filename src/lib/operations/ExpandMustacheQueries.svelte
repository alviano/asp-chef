<script module>
    // the logic of the operation is in ExpandMustacheQueries.logic.ts
    import * as logic from "./ExpandMustacheQueries.logic";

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
        {key: 'predicate', label: 'Predicate', help: "Its atoms contain the text to expand", placeholder: 'predicate', testid: 'ExpandMustacheQueries-predicate'},
        {key: 'recursively', label: 'Expand queries again', help: "Also the {{ }} queries that come from other queries"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
