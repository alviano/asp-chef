<script module>
    // the logic of the operation is in CThree.js.logic.ts
    import * as logic from "./CThree.js.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import BillboardJs from "../+Billboard.js.svelte";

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
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.predicate} oninput={edit} data-testid="ChartJS-predicate" />
        <Button outline={!options.multistage} onclick={() => { options.multistage = !options.multistage; edit(); }}>Multi-Stage</Button>
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <Button outline={!options.show_model_index} onclick={() => { options.show_model_index = !options.show_model_index; edit(); }}>Model Index</Button>
    </InputGroup>
    {#snippet output()}
        <div >
            <div class="m-1" style="overflow-y: auto;">
                {#each models as model, model_index (model_index)}
                    {#if options.show_model_index}
                        <h6 class="text-center">Model #{model_index + 1}</h6>
                    {/if}
                    {#key model}
                        {#each model.filter(atom => atom.predicate === options.predicate) as configuration, item_index (item_index)}
                            <BillboardJs part={model} index={index} configuration_atom={configuration} multistage={options.multistage} />
                        {/each}
                    {/key}
                {/each}
            </div>
        </div>
    {/snippet}
</Operation>
