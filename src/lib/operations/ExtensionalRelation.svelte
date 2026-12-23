<script module>
    // the logic of the operation is in ExtensionalRelation.logic.ts
    import * as logic from "./ExtensionalRelation.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";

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
        <InputGroupText>Height</InputGroupText>
        <Input type="number"
               bind:value={options.height}
               min="20"
               step="20"
               style="max-width: 5em;"
               oninput={edit}
        />
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text"
               bind:value={options.predicate}
               placeholder="relation predicate"
               oninput={edit}
               data-testid="ExtensionalRelation-predicate"
        />
    </InputGroup>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="ExtensionalRelation-content">
        <CodeMirror bind:value={options.instances}
                    placeholder={`One or more instances...`}
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.instances}</pre>
    </div>
</Operation>
