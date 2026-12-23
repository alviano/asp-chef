<script module>
    // the logic of the operation is in LuaExpression@-terms.logic.ts
    import * as logic from "./LuaExpression@-terms.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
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
        <InputGroupText style="width: 10em;">Encode predicate</InputGroupText>
        <Input type="text"
               bind:value={options.encode_predicate}
               placeholder="encode predicate"
               oninput={edit}
               data-testid="LuaExpression@-terms-encode-predicate"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Prefix</InputGroupText>
        <Input type="text"
               bind:value={options.prefix}
               placeholder="string_"
               oninput={edit}
               data-testid="LuaExpression@-terms-prefix}"
        />
    </InputGroup>
</Operation>
