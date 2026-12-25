<script module>
    // the logic of the operation is in Graph.logic.ts
    import * as logic from "./Graph.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const model2graph = logic.model2graph;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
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
    let number_of_models = $state.raw(0);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        Recipe.show_in_view(id, async (input, options) => {
            number_of_models = input.length;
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
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Height</InputGroupText>
        <Input type="number" min="50" step="50" bind:value={options.height} oninput={edit} style="max-width: 5em;" />
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.predicate} oninput={edit} data-testid="Graph-predicate" />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <Button outline={!copy_layout} onclick={() => { copy_layout = !copy_layout; }} title="Copy the position of nodes in the clipboard when the graph is dragged"><Icon name="clipboard-plus" /></Button>
    </InputGroup>
    {#if number_of_models !== 1}
        <InputGroup>
            <InputGroupText>
                Error: expecting 1 model in input, {number_of_models} models found!
            </InputGroupText>
        </InputGroup>
    {/if}
    <InputGroup>
        <InputGroupText>Highlight color</InputGroupText>
        <Input type="text" placeholder="Color..." bind:value={options.search_color} onchange={edit} />
        <InputGroupText>Highlight text color</InputGroupText>
        <Input type="text" placeholder="Text color..." bind:value={options.search_text_color} onchange={edit} />
    </InputGroup>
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
            <InputGroup>
                <InputGroupText>Search</InputGroupText>
                <Input type="search" placeholder="Search..." bind:value={options.search} onchange={edit} />
            </InputGroup>
        </div>
    {/snippet}
</Operation>
