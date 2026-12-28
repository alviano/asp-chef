<script module>
    // the logic of the operation is in SWIProlog.logic.ts
    import * as logic from "./SWIProlog.logic";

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
        {key: 'number', label: 'Answers to find', help: "0 finds all of them", min: 0, main: true, testid: 'SWIProgram-number'},
        {key: 'program_predicate', label: 'Program predicate', help: "Its content is the program; the other atoms are its facts", placeholder: 'predicate', testid: 'SWIProgram-program_predicate'},
        {key: 'query_predicate', label: 'Query predicate', help: "Its content is the query", placeholder: 'predicate', testid: 'SWIProgram-query_predicate'},
        {key: 'output_predicate', label: 'Output predicate', help: "One atom for each answer, with the values of the variables in alphabetical order", placeholder: 'predicate', testid: 'SWIProgram-output_predicate'},
        {key: 'multistage', label: 'Expand queries again', help: "Also the {{ }} queries that come from other queries"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
