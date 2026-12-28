<script module>
    // the logic of the operation is in ExtensionalRelation.logic.ts
    import * as logic from "./ExtensionalRelation.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Operation from "$lib/Operation.svelte";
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
        {key: 'predicate', label: 'Predicate', help: "Of the atoms made from the instances", placeholder: 'relation predicate', main: true, testid: 'ExtensionalRelation-predicate'},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="ExtensionalRelation-content">
        <CodeMirror asp bind:value={options.instances} completion={() => ({models: Recipe.models_before(id), terms: true})}
                    placeholder="One or more instances..."
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.instances}</pre>
    </div>
    <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
