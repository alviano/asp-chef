<script module>
    // the logic of the operation is in PredicatetoConstants.logic.ts
    import * as logic from "./PredicatetoConstants.logic";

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
        <InputGroupText>Constants Predicate</InputGroupText>
        <Input type="text" placeholder="__const__" bind:value={options.constants_predicate} oninput={edit} data-testid="PredicateToConstants-constants_predicate" />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <InputGroupText>Output Predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="predicate"
               oninput={edit}
               data-testid="PredicateToConstants-output_predicate"
        />
    </InputGroup>
</Operation>
