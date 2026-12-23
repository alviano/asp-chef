<script module>
    // the logic of the operation is in ExpandTemplates.logic.ts
    import * as logic from "./ExpandTemplates.logic";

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
        <InputGroupText style="width: 10em;">Templates Library</InputGroupText>
        <Input type="text"
               bind:value={options.custom_template_input_predicate}
               placeholder="predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Program</InputGroupText>
        <Input type="text"
               bind:value={options.program_predicate}
               placeholder="program predicate"
               oninput={edit}
        />
    </InputGroup>
</Operation>
