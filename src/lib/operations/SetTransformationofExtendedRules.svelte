<script module>
    // the logic of the operation is in SetTransformationofExtendedRules.logic.ts
    import * as logic from "./SetTransformationofExtendedRules.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const values = logic.values;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Input} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";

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
    <div class="m-3">
        <Input type="select" aria-label={operation} bind:value={options.value} onchange={edit}>
            {#each Object.keys(values) as key (key)}
                <option value={key}>{key}: {values[key]}</option>
            {/each}
        </Input>
    </div>
</Operation>
