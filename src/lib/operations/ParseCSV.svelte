<script module>
    // the logic of the operation is in ParseCSV.logic.ts
    import * as logic from "./ParseCSV.logic";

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
        {key: 'decode_predicate', label: 'Decode predicate', help: "Its atoms contain the CSV text", placeholder: 'decode predicate', testid: 'ParseCSV-decode-predicate'},
        {key: 'separator', label: 'Separator', help: "Between the values: TAB, COMMA, SPACE or a character", placeholder: 'TAB|SPACE|char', testid: 'ParseCSV-separator'},
        {key: 'output_predicate', label: 'Predicate for the cells', help: "Used as cell(row, column, value)", placeholder: 'predicate', testid: 'ParseCSV-output-predicate'},
        {key: 'echo_encoded_content', label: 'Keep encoded content', help: "Leaves the CSV text in the output"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
