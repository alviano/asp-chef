<script module>
    // the logic of the operation is in SortbyPredicateorArgument.logic.ts
    import * as logic from "./SortbyPredicateorArgument.logic";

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

    function toggle_descending() {
        options.descending = !options.descending;
        edit();
    }

    const fields = [
        {key: 'sort_index', label: 'Sort by argument', help: "0 sorts by predicate", main: true, min: 0, testid: 'SortByPredicateOrArgument-sort-index'},
        {key: 'descending', label: 'Descending', help: "From the last to the first", main: true},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
