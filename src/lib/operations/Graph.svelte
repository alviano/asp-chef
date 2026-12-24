<script module>
    // the logic of the operation is in Graph.logic.ts
    import * as logic from "./Graph.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const model2graph = logic.model2graph;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Alert, Button, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Options from "$lib/Options.svelte";
    import {onDestroy, onMount, tick} from "svelte";
    import GraphCanvas from "$lib/operations/+GraphCanvas.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let copy_layout = $state.raw(false);

    let graphs = $state.raw([]);
    let number_of_models = $state.raw(undefined);     // not known yet
    let has_graph = $state.raw(false);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function select_model() {
        Recipe.add_operation('Select Model', Recipe.operation_default_options('Select Model'), index);
    }

    onMount(() => {
        Recipe.show_in_view(id, async (input, options) => {
            number_of_models = input.length;
            has_graph = input.length > 0 && input[0].some(atom => atom.predicate === options.predicate);
            graphs = [];
            await tick();
            if (input.length > 0) {
                graphs = [model2graph(Recipe.operation_context(index, id), input[0], options)];
            }
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });

    const warning = $derived(number_of_models === undefined ? ''
        : number_of_models === 0 ? "No model in input: there is nothing to show."
        : [number_of_models > 1 && `Only the first of the ${number_of_models} models in input is shown.`,
            !has_graph && `The ${number_of_models > 1 ? 'first ' : ''}model has no atoms ${options.predicate}: there is nothing to show.`].filter(Boolean).join(' '));

    const fields = [
        {key: 'predicate', label: 'Predicate', help: "Its atoms describe the graph", placeholder: 'predicate', testid: 'Graph-predicate'},
        {key: 'search_color', label: 'Color of found nodes', help: "Behind the nodes that match the search", placeholder: 'Color...'},
        {key: 'search_text_color', label: 'Text of found nodes', help: "Color of the text in those nodes", placeholder: 'Text color...'},
        {key: 'echo', label: 'Keep the description', help: "Leaves the atoms of the graph in the output"},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit}>
        <div class="option-row">
            <label for="{id}-copy-layout">Copy positions</label>
            <div class="option-control">
                <input id="{id}-copy-layout" type="checkbox" class="checkbox checkbox-sm" bind:checked={copy_layout} />
            </div>
            <span class="option-help">Copies the position of nodes when one is dragged (not saved in the recipe)</span>
        </div>
    </Options>
    {#if warning}
        <Alert color="warning" class="d-flex align-items-center gap-2" role="status" data-testid="Graph-warning">
            <Icon name="exclamation-triangle" />
            <span style="flex: 1; min-width: 0;">{warning}</span>
            {#if number_of_models > 1}
                <Button size="sm" onclick={select_model} title="Add Select Model before this ingredient">Choose the model</Button>
            {/if}
        </Alert>
    {/if}
    {#snippet output()}
        <div >
            {#each graphs as graph, item_index (item_index)}
                <GraphCanvas
                        {graph}
                        predicate={options.predicate}
                        {copy_layout}
                        max_height={options.height}
                        search_pattern={options.search}
                        search_color={options.search_color}
                        search_text_color={options.search_text_color}
                />
            {/each}
            <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} readonly={options.readonly} />
            <InputGroup>
                <InputGroupText>Search</InputGroupText>
                <Input type="search" placeholder="Search..." bind:value={options.search} onchange={edit} />
            </InputGroup>
        </div>
    {/snippet}
</Operation>
