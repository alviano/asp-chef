<script module>
    // the logic of the operation is in MoveBefore.logic.ts
    import * as logic from "./MoveBefore.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {Input, InputGroup, InputGroupText} from "$lib/ui";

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
    </InputGroup>
    <InputGroup>
        <InputGroupText class="w-100"><strong>Patterns</strong></InputGroupText>
    </InputGroup>
    <CodeMirror asp bind:value={options.atoms} completion={() => ({models: Recipe.models_before(id), decode: options.program_predicate})}
                lineWrapping={true}
                placeholder="predicate(const,Var,...). ..."
                onchange={edit}
    />
</Operation>
