<script module>
    // the logic of the operation is in SWIProlog.logic.ts
    import * as logic from "./SWIProlog.logic";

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
        <InputGroupText>Program and Query Predicates</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.program_predicate} oninput={edit} data-testid="SWIProgram-program_predicate" />
        <Input type="text" placeholder="predicate" bind:value={options.query_predicate} oninput={edit} data-testid="SWIProgram-query_predicate" />
        <Button outline={!options.multistage} onclick={() => { options.multistage = !options.multistage; edit(); }}>Multi-Stage</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText>Output Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.output_predicate} oninput={edit} data-testid="SWIProgram-output_predicate" />
    </InputGroup>
</Operation>
