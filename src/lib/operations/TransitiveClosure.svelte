<script module>
    // the logic of the operation is in TransitiveClosure.logic.ts
    import * as logic from "./TransitiveClosure.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, FormGroup, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input_predicates = $state.raw([]);
    let show_predicate_list = $state.raw(false);

    function toggle_show_predicate_list() {
        show_predicate_list = !show_predicate_list;
    }

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            input_predicates = Utils.predicates(input).filter(predicate => predicate !== 'CONSTANTS');
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 10em;">Input predicate</InputGroupText>
        <Input type="text"
               bind:value={options.input_predicate}
               placeholder="input predicate"
               oninput={edit}
               data-testid="TransitiveClosure-input-predicate"
        />
        <Button aria-label="List of predicates" onclick={() => toggle_show_predicate_list()}>
            <Icon name="list-ul" />
        </Button>
    </InputGroup>
    {#if show_predicate_list}
        <FormGroup class="p-3">
            {#each input_predicates as predicate (predicate)}
                <Input type="radio"
                       bind:group={options.input_predicate}
                       value={predicate}
                       label={predicate}
                />
            {/each}
        </FormGroup>
    {/if}
    <InputGroup>
        <InputGroupText style="width: 10em;">Closure predicate</InputGroupText>
        <Input type="text"
               bind:value={options.closure_predicate}
               placeholder="closure predicate"
               oninput={edit}
               data-testid="TransitiveClosure-closure-predicate"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Encode predicate</InputGroupText>
        <Input type="text"
               bind:value={options.encode_predicate}
               placeholder="encode predicate"
               oninput={edit}
               data-testid="TransitiveClosure-encode-predicate"
        />
    </InputGroup>
</Operation>
