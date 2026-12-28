<script module>
    // the logic of the operation is in SelectPredicates.logic.ts
    import * as logic from "./SelectPredicates.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Button, Icon, Input} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onMount} from "svelte";
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input_predicates = $state.raw([]);
    let program_predicates = $state.raw(new Set());

    let new_predicate = $state.raw('');

    // recipes saved before other_predicates was introduced don't have it
    function other_predicates() {
        return options.other_predicates ?? [];
    }

    // options are owned by the recipe panel: build new arrays and store them, never mutate options in place
    function edit(predicates, other_predicates) {
        Recipe.edit_operation(id, index, {...options, predicates, other_predicates});
    }

    function toggle_predicate(predicate) {
        const others = other_predicates().filter(other => other !== predicate);
        if (options.predicates.includes(predicate)) {
            edit(options.predicates.filter(included => included !== predicate), [...others, predicate]);
        } else {
            edit([...options.predicates, predicate], others);
        }
    }

    function remove_predicate(predicate) {
        edit(options.predicates.filter(included => included !== predicate),
            other_predicates().filter(other => other !== predicate));
    }

    function add_predicate(predicate) {
        if (options.predicates.includes(predicate)) {
            Utils.snackbar(`${predicate} already included!`, {color: 'warning'})
        } else {
            toggle_predicate(predicate);
        }
    }

    onMount(() => {
        if (id !== undefined) {
            return Recipe.show_in_view(id, (input) => {
                program_predicates = new Set(Utils.predicates(input));
                input_predicates = Array.from([...new Set([...program_predicates, ...options.predicates, ...other_predicates()])]).sort();
            });
        }
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div class="choices" role="group" aria-label="Predicates in the output">
        {#each input_predicates as predicate (predicate)}
            {const selected = $derived(options.predicates.includes(predicate))}
            <button type="button" class="choice" aria-pressed={selected} onclick={() => toggle_predicate(predicate)}
                    title="Include/exclude this predicate in the output"
                    data-testid="SelectPredicates-{predicate}">
                <Icon name={selected ? 'check-lg' : 'eye-slash'} />
                {predicate}
            </button>
            {#if !program_predicates.has(predicate)}
                <button type="button" class="choice-remove" onclick={() => remove_predicate(predicate)}
                        title="Forget this predicate (not occurring in the program)" aria-label="Forget {predicate}">
                    <Icon name="x-lg" />
                </button>
            {/if}
        {/each}
        <span class="choice-new">
            <Input type="text"
                   bind:value={new_predicate}
                   placeholder="predicate"
                   aria-label="Another predicate"
                   onkeydown={(event) => { if (event.key === 'Enter') { add_predicate(new_predicate) } }}
            />
            <Button size="sm" onclick={() => add_predicate(new_predicate)} title="Add as selected predicate">
                <Icon name="plus-lg" />
            </Button>
        </span>
    </div>
</Operation>
