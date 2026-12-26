<script module>
    // the logic of the operation is in SelectModel.logic.ts
    import * as logic from "./SelectModel.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Input} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let number_of_models = $state.raw(options ? options.model_index : 100);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            number_of_models = input.length;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div class="m-3" >
            <Input type="range" aria-label="Model"
                   min={1}
                   max={number_of_models}
                   bind:value={options.model_index}
                   onchange={edit}
                   />
            <code class="float-end" style="pointer-events: none;">
                model {options.model_index} of {number_of_models}
            </code>
        </div>
    {/snippet}
</Operation>
