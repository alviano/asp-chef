<script module>
    // the logic of the operation is in HerbrandBase.logic.ts
    import * as logic from "./HerbrandBase.logic";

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
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 8em;">Program</InputGroupText>
        <Input type="text"
               bind:value={options.program_predicate}
               placeholder="program predicate"
               oninput={edit}
        />
        <Button outline={!options.echo_program} onclick={() => { options.echo_program = !options.echo_program; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Result</InputGroupText>
        <Input type="text"
               bind:value={options.herbrand_base_predicate}
               placeholder="Herbrand base predicate"
               oninput={edit}
        />
    </InputGroup>
</Operation>
