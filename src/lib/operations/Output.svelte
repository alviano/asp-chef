<script module>
    // the logic of the operation is in Output.logic.ts
    import * as logic from "./Output.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import {onDestroy, onMount} from "svelte";
    import ModelsView from "$lib/ModelsView.svelte";
    import {Utils} from "$lib/utils";

    let {id, options = $bindable(), index, add_to_recipe, keybinding} = $props();

    let models = $state.raw([]);  // replaced as a whole on each run: no need to proxy every atom
    let text_value = $derived(Utils.flatten_output(models));

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            models = input;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div style="height: {options.height}px; overflow-y: auto" data-testid="Output-textarea">
            <ModelsView {models} open_first={3} />
            <pre class="d-test">{text_value}</pre>
        </div>
        <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} readonly={options.readonly} />
    {/snippet}
</Operation>
