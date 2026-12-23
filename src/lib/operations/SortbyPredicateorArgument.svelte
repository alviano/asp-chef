<script module>
    // the logic of the operation is in SortbyPredicateorArgument.logic.ts
    import * as logic from "./SortbyPredicateorArgument.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";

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

    function toggle_descending() {
        options.descending = !options.descending;
        edit();
    }

</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Index</InputGroupText>
        <Input type="number"
               min="0"
               bind:value={options.sort_index}
               oninput={edit}
               data-testid="SortByPredicateOrArgument-sort-index"
        />
        <Button outline={!options.descending} onclick={toggle_descending}>Descending</Button>
    </InputGroup>
</Operation>
