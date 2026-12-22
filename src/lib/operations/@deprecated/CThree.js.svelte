<script module>
    import {Option, Recipe} from "$lib/recipe";

    const operation = "@deprecated/CThree.js";
    export const default_extra_options = {
        predicate: Option("__chart__", "Predicate containing the chart configuration (Base64 JSON)", "predicate_name"),
        multistage: Option(false, "Reiterated expansion of Mustache queries in chart configuration", "boolean"),
        echo: Option(false, "Include chart configuration in output", "boolean"),
        show_model_index: Option(false, "Show model index above chart", "boolean"),
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            listeners.get(id)(input);
        } catch (error) { /* component not mounted, possibly because of headless mode */ }
        return options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));
    });
</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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
        listeners.set(id, (input) => {
            models = input;
        });
    });

    onDestroy(() => {
        listeners.delete(id);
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
                {#each models as model, model_index}
                    {#if options.show_model_index}
                        <h6 class="text-center">Model #{model_index + 1}</h6>
                    {/if}
                    {#key model}
                        {#each model.filter(atom => atom.predicate === options.predicate) as configuration}
                            <BillboardJs part={model} index={index} configuration_atom={configuration} multistage={options.multistage} />
                        {/each}
                    {/key}
                {/each}
            </div>
        </div>
    {/snippet}
</Operation>
