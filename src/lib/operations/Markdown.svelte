<script module>
    // the logic of the operation is in Markdown.logic.ts
    import * as logic from "./Markdown.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";
    import {Recipe} from "$lib/recipe";
    import {onMount} from "svelte";
    import Markdown from "./+Markdown.svelte";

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
        if (id !== undefined) {
            return Recipe.show_in_view(id, (input) => {
                models = input;
            });
        }
    });

    const fields = [
        {key: 'predicate', label: 'Predicate', help: "Its atoms contain the text to show", placeholder: 'predicate', testid: 'Markdown-predicate'},
        {key: 'multistage', label: 'Expand queries again', help: "Also the {{ }} queries that come from other queries"},
        {key: 'echo', label: 'Keep encoded content', help: "Leaves the text in the output"},
        {key: 'show_model_index', label: 'Model numbers', help: "A title above the text of each model"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    {#snippet output()}
        <div  data-testid="Markdown-output">
            {#each models as model, model_index (model_index)}
                {#if options.show_model_index}
                    <h6 class="text-center">Model #{model_index + 1}</h6>
                {/if}
                {#key model}
                    {#each model.filter(atom => atom.predicate === options.predicate) as configuration, item_index (item_index)}
                        <Markdown part={model} index={index} configuration_atom={configuration} multistage={options.multistage} />
                    {/each}
                {/key}
            {/each}
        </div>
    {/snippet}
</Operation>
