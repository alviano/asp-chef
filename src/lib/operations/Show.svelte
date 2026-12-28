<script module>
    // the logic of the operation is in Show.logic.ts
    import * as logic from "./Show.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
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
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="Show-content">
        <CodeMirror asp bind:value={options.rules} completion={() => ({models: Recipe.models_before(id)})}
                    placeholder="One or more #show directives..."
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.rules}</pre>
    </div>
    <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
</Operation>
