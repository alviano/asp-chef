<script module>
    // the logic of the operation is in ToZeroSimplificationVersion.logic.ts
    import * as logic from "./ToZeroSimplificationVersion.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";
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
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Extra atoms</InputGroupText>
        <Input type="text"
               bind:value={options.extra_atoms_predicate}
               placeholder="extra atoms predicate"
               oninput={edit}
        />
        <Button outline={!options.echo_extra_atoms_predicate} onclick={() => { options.echo_extra_atoms_predicate = !options.echo_extra_atoms_predicate; edit(); }}>Echo</Button>
    </InputGroup>
    <CodeMirror bind:value={options.extra_atoms}
                lineWrapping={true}
                placeholder="more_extra_atoms(const,Var,...). ..."
                onchange={edit}
    />
</Operation>
