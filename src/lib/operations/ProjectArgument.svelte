<script module>
    // the logic of the operation is in ProjectArgument.logic.ts
    import * as logic from "./ProjectArgument.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import {Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";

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
        <InputGroupText>Index</InputGroupText>
        <Input type="number"
               min="1"
               bind:value={options.index}
               oninput={edit}
               data-testid="ProjectArgument-index"
        />
    </InputGroup>
</Operation>
