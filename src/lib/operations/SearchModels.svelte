<script module>
    // the logic of the operation is in SearchModels.logic.ts
    import * as logic from "./SearchModels.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Options from "$lib/Options.svelte";
    import {Recipe} from "$lib/recipe";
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
        {key: 'number', label: 'Models to find', help: "0 finds all of them (turn off the error below)", min: 0, testid: 'SearchModels-models'},
        {key: 'raises', label: 'Error if the number differs', help: "Otherwise the recipe goes on with the models found"},
        {key: 'decode_predicate', label: 'Decode predicate', help: "Its content is added to the program", placeholder: 'decode predicate', testid: 'SearchModels-decode-predicate'},
        {key: 'echo_encoded_content', label: 'Keep encoded content', help: "Leaves the encoded atom in the program"},
        {key: 'input_as_constraints', label: 'Input as constraints', help: "Models must agree with the input"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="SearchModels-rules">
        <CodeMirror asp bind:value={options.rules} completion={() => ({models: Recipe.models_before(id), decode: options.decode_predicate})}
                    placeholder="One or more ASP rules..."
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.rules}</pre>
    </div>
    <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
