<script module>
    // the logic of the operation is in Server.logic.ts
    import * as logic from "./Server.logic";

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
        <InputGroupText style="width: 6em;">Decode</InputGroupText>
        <Input type="text"
               bind:value={options.decode_predicate}
               placeholder="decode predicate"
               oninput={edit}
               data-testid="Server-decode-predicate"
        />
        <Button outline={!options.echo_encoded_content} onclick={() => { options.echo_encoded_content = !options.echo_encoded_content; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 6em;">URL</InputGroupText>
        <Input type="text"
               bind:value={options.url}
               placeholder="https://..."
               onchange={edit}
               data-testid="Server-url"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 6em;">Options</InputGroupText>
        <Input type="text"
               bind:value={options.options}
               placeholder="server options"
               oninput={edit}
               data-testid="Server-options"
        />
    </InputGroup>
</Operation>
