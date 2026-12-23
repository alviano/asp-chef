<script module>
    // the logic of the operation is in JSONPathPlus.logic.ts
    import * as logic from "./JSONPathPlus.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {JSONPath} from "jsonpath-plus";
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
        <InputGroupText>Decode</InputGroupText>
        <Input type="text"
               bind:value={options.decode_predicate}
               placeholder="decode predicate"
               oninput={edit}
        />
        <Button outline={!options.echo_encoded_content} onclick={() => { options.echo_encoded_content = !options.echo_encoded_content; edit(); }}>Echo</Button>
    </InputGroup>
    <Input type="text"
           bind:value={options.query}
           placeholder="$.phoneNumbers[:1].type"
           oninput={edit}
           data-testid="JSONPath-query"
    />
    <InputGroup>
        <InputGroupText>Output predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="predicate"
               oninput={edit}
               data-testid="JSONPath-output-predicate"
        />
    </InputGroup>
</Operation>
