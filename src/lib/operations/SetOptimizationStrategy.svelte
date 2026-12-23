<script module>
    // the logic of the operation is in SetOptimizationStrategy.logic.ts
    import * as logic from "./SetOptimizationStrategy.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const algorithms = logic.algorithms;
    const shrink_algorithms = logic.shrink_algorithms;
    const usc_options = logic.usc_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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
        <InputGroup>
            <InputGroupText style="width: 9em;">Algorithm</InputGroupText>
            <Input type="select" bind:value={options.algorithm} onchange={edit}>
                {#each Object.keys(algorithms) as key}
                    <option value={key}>{key}: {algorithms[key]}</option>
                {/each}
            </Input>
        </InputGroup>
        {#if options.algorithm.startsWith('usc,')}
            {#if options.algorithm === 'usc,k'}
                <InputGroup>
                    <InputGroupText style="width: 9em;">k size</InputGroupText>
                    <Input type="number" bind:value={options.k_parameter} min="0" oninput={edit} />
                </InputGroup>
            {/if}

            <InputGroup>
                <InputGroupText style="width: 9em;">Shrinking</InputGroupText>
                <Input type="select" bind:value={options.shrink_algorithm} onchange={edit}>
                    {#each Object.keys(shrink_algorithms) as key}
                        <option value={key}>{key}: {shrink_algorithms[key]}</option>
                    {/each}
                </Input>
            </InputGroup>
            <InputGroup>
                <InputGroupText style="width: 9em;">Limit conflicts</InputGroupText>
                <Input type="number" name="limit" bind:value={options.shrink_limit} min="0" oninput={edit} />
            </InputGroup>

            <Input class='mt-3' type="switch" label={usc_options['disjoint']} bind:checked={options.disjoint} onchange={edit} />
            <Input type="switch" label={usc_options['succinct']} bind:checked={options.succinct} onchange={edit} />
            <Input type="switch" label={usc_options['stratify']} bind:checked={options.stratify} onchange={edit} />
        {/if}
    </div>
</Operation>
