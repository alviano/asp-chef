<script module>
    // the logic of the operation is in Network.logic.ts
    import * as logic from "./Network.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Options from "$lib/Options.svelte";
    import {onDestroy, onMount} from "svelte";
    import Network from "./+Network.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let models = $state.raw([]);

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

    const fields = [
        {key: 'predicate', label: 'Predicate', help: "Its atoms contain the network to show", placeholder: 'predicate', testid: 'Vis.js-predicate'},
        {key: 'multistage', label: 'Expand queries again', help: "Also the {{ }} queries that come from other queries"},
        {key: 'echo', label: 'Keep encoded content', help: "Leaves the network in the output"},
        {key: 'show_model_index', label: 'Model numbers', help: "A title above the network of each model"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    {#snippet output()}
        <div >
            <div class="m-1" style="overflow-y: auto;">
                {#each models as model, model_index (model_index)}
                    {#if options.show_model_index}
                        <h6 class="text-center">Model #{model_index + 1}</h6>
                    {/if}
                    {#key model}
                        {#each model.filter(atom => atom.predicate === options.predicate) as configuration, item_index (item_index)}
                            <Network part={model} index={index} configuration_atom={configuration} multistage={options.multistage} height={options.height} />
                        {/each}
                    {/key}
                {/each}
            </div>
            <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} readonly={options.readonly} />
        </div>
    {/snippet}
</Operation>
