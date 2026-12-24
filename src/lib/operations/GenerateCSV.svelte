<script module>
    // the logic of the operation is in GenerateCSV.logic.ts
    import * as logic from "./GenerateCSV.logic";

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
        {key: 'input_predicate', label: 'Predicate of the cells', help: "Used as cell(row, column, value)", placeholder: 'input predicate', testid: 'GenerateCSV-input-predicate'},
        {key: 'separator', label: 'Separator', help: "Between the values: TAB, COMMA, SPACE or a character", placeholder: 'TAB|SPACE|char', testid: 'GenerateCSV-separator'},
        {key: 'encode_predicate', label: 'Predicate for the CSV', help: "Wraps the encoded CSV text", placeholder: 'encode predicate', testid: 'GenerateCSV-encode-predicate'},
        {key: 'echo_input', label: 'Keep the input', help: "Leaves the input in the output"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
