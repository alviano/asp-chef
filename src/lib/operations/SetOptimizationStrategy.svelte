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
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";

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

    const choices = (names) => Object.keys(names).map(name => [name, `${name}: ${names[name]}`]);
    const fields = $derived([
        {key: 'algorithm', label: 'Algorithm', main: true, wide: true, choices: choices(algorithms)},
        ...!options.algorithm.startsWith('usc,') ? [] : [
            ...options.algorithm !== 'usc,k' ? [] : [{key: 'k_parameter', label: 'k size', help: "Bound for the size of constraints (0: dynamic)", min: 0, testid: 'SetOptimizationStrategy-k'}],
            {key: 'shrink_algorithm', label: 'Shrinking', wide: true, choices: choices(shrink_algorithms)},
            {key: 'shrink_limit', label: 'Limit conflicts', help: "While shrinking a core, 2 to this power (0: no limit)", min: 0, testid: 'SetOptimizationStrategy-limit'},
            {key: 'disjoint', label: 'Disjoint cores', help: usc_options['disjoint']},
            {key: 'succinct', label: 'Succinct', help: usc_options['succinct']},
            {key: 'stratify', label: 'Stratify', help: usc_options['stratify']},
        ],
    ]);
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
