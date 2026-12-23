<script module>
    // the logic of the operation is in UnreifyProgram.logic.ts
    import * as logic from "./UnreifyProgram.logic";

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
        <InputGroupText style="width: 10em;">Encode predicate</InputGroupText>
        <Input type="text"
               bind:value={options.encode_predicate}
               placeholder="encode predicate"
               oninput={edit}
               data-testid="UnreifyProgram-encode-predicate"
        />
        <Button style="width: 18em;" outline={!options.unconditional_show_directives_to_facts} onclick={() => { options.unconditional_show_directives_to_facts = !options.unconditional_show_directives_to_facts; edit(); }}>Unconditional Show to Facts</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Atom predicate</InputGroupText>
        <Input type="text"
               bind:value={options.atom_predicate}
               placeholder="atom predicate"
               oninput={edit}
               data-testid="UnreifyProgram-atom-predicate"
        />
        <Button style="width: 12em;" outline={!options.include_show_directives} onclick={() => { options.include_show_directives = !options.include_show_directives; edit(); }}>Show directives</Button>
        <Button style="width: 6em;" outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
    </InputGroup>
</Operation>
