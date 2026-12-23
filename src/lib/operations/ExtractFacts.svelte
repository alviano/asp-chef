<script module>
    // the logic of the operation is in ExtractFacts.logic.ts
    import * as logic from "./ExtractFacts.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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
    <InputGroup>
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text"
               bind:value={options.predicate}
               placeholder="predicate"
               oninput={edit}
               data-testid="ExtractFacts-predicate"
        />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <Button outline={!options.block_process} onclick={() => { options.block_process = !options.block_process; edit(); }}>Block Process</Button>
        <Button outline={!options.raise_error} onclick={() => { options.raise_error = !options.raise_error; edit(); }}>Raise Error</Button>
    </InputGroup>
</Operation>