<script module>
    // the logic of the operation is in Markdown.logic.ts
    import * as logic from "./Markdown.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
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
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.predicate} oninput={edit} data-testid="Markdown-predicate" />
        <Button outline={!options.multistage} onclick={() => { options.multistage = !options.multistage; edit(); }}>Multi-Stage</Button>
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <Button outline={!options.show_model_index} onclick={() => { options.show_model_index = !options.show_model_index; edit(); }}>Model Index</Button>
    </InputGroup>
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
