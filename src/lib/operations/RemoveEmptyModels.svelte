<script module>
    // the logic of the operation is in RemoveEmptyModels.logic.ts
    import * as logic from "./RemoveEmptyModels.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import {Input, InputGroup, Label} from "@sveltestrap/sveltestrap";
    import {onDestroy, onMount} from "svelte";
    import {Utils} from "$lib/utils";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input_predicates = $state.raw([]);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function toggle_predicate(predicate) {
        const index_of_predicate = options.ignored_predicates.indexOf(predicate);
        if (index_of_predicate !== -1) {
            options.ignored_predicates.splice(index_of_predicate, 1);
        } else {
            options.ignored_predicates.push(predicate);
        }
        edit();
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            input_predicates = Utils.predicates(input);
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div class="m-3">
        <Label>Excluded predicates</Label>
        {#each input_predicates as predicate}
            <div role="button" tabindex="0"  onclick={() => toggle_predicate(predicate)} onkeydown={() => {}}>
                <InputGroup>
                    <Input type="switch" checked={options.ignored_predicates.includes(predicate)} />
                    <Label>{predicate}</Label>
                </InputGroup>
            </div>
        {/each}
    </div>
</Operation>