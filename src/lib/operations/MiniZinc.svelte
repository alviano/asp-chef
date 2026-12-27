<script module>
    // the logic of the operation is in MiniZinc.logic.ts
    import * as logic from "./MiniZinc.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Options from "$lib/Options.svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";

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
        {key: 'number', label: 'Solutions to find', help: "0 finds all of them", min: 0, testid: 'MiniZinc-number'},
        {key: 'input_predicate', label: 'Input predicate', help: "Its atoms are the data of the model", placeholder: 'input predicate', testid: 'MiniZinc-input-predicate'},
        {key: 'decode_predicate', label: 'Decode predicate', help: "Its content is added to the model", placeholder: 'decode predicate', testid: 'MiniZinc-decode-predicate'},
        {key: 'output_predicate', label: 'Output predicate', help: "Wraps the values of the solutions", placeholder: 'output predicate', testid: 'MiniZinc-output-predicate'},
        {key: 'echo', label: 'Keep the input', help: "Leaves the data in the output"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="MiniZinc-model">
        <CodeMirror bind:value={options.model}
                    placeholder="MiniZinc model..."
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.model}</pre>
    </div>
    <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
