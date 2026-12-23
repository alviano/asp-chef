<script module>
    // the logic of the operation is in ImageGeneration.logic.ts
    import * as logic from "./ImageGeneration.logic";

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
        <InputGroupText style="min-width: 8em;">Configuration</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.input_predicate} oninput={edit} data-testid="ComfyUI-ImageGeneration-input-predicate" />
        <Button outline={!options.multistage} onclick={() => { options.multistage = !options.multistage; edit(); }}>Multi-Stage</Button>
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="min-width: 8em;">Output</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.output_predicate} oninput={edit} />
    </InputGroup>
</Operation>
