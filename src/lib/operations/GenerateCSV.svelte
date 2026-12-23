<script module>
    // the logic of the operation is in GenerateCSV.logic.ts
    import * as logic from "./GenerateCSV.logic";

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
        <InputGroupText>Input predicate</InputGroupText>
        <Input type="text"
               bind:value={options.input_predicate}
               placeholder="input predicate"
               oninput={edit}
               data-testid="GenerateCSV-input-predicate"
        />
        <Button outline={!options.echo_input} onclick={() => { options.echo_input = !options.echo_input; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText>Encode predicate</InputGroupText>
        <Input type="text"
               bind:value={options.encode_predicate}
               placeholder="encode predicate"
               oninput={edit}
               data-testid="GenerateCSV-encode-predicate"
        />
        <InputGroupText>Separator</InputGroupText>
        <Input type="text"
               bind:value={options.separator}
               placeholder="TAB|SPACE|char"
               oninput={edit}
               data-testid="GenerateCSV-separator"
        />
    </InputGroup>
</Operation>
