<script module>
    // the logic of the operation is in RegexSubstitution.logic.ts
    import * as logic from "./RegexSubstitution.logic";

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
        <InputGroupText style="width: 10em;">Decode/Encode</InputGroupText>
        <Input type="text"
               bind:value={options.decode_predicate}
               placeholder="decode predicate"
               oninput={edit}
               data-testid="RegexSubstitution-predicate"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Pattern</InputGroupText>
        <InputGroupText><code>/</code></InputGroupText>
        <Input type="text"
               bind:value={options.pattern}
               placeholder="Person: (\w+)\s(\w+)\n"
               oninput={edit}
               data-testid="RegexSubstitution-pattern"
        />
        <InputGroupText><code>/</code></InputGroupText>
        <Input type="text" style="max-width: 5em;"
               bind:value={options.pattern_flags}
               placeholder="gi"
               oninput={edit}
               data-testid="RegexSubstitution-pattern-flags"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Replacement</InputGroupText>
        <Input type="text"
               bind:value={options.replacement}
               placeholder="Person: $2, $1."
               oninput={edit}
               data-testid="RegexSubstitution-replacement"
        />
    </InputGroup>
</Operation>
