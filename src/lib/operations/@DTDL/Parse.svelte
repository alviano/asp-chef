<script module>
    // the logic of the operation is in Parse.logic.ts
    import * as logic from "./Parse.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {DTDL} from "$lib/operations/@DTDL/dtdl.js";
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
    <InputGroup>
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.predicate} oninput={edit} data-testid="DTDL-predicate" />
        <InputGroupText>Prefix</InputGroupText>
        <Input type="text" placeholder="prefix" bind:value={options.prefix} oninput={edit} data-testid="DTDL-prefix" />
    </InputGroup>
</Operation>
