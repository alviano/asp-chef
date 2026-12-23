<script module>
    // the logic of the operation is in OpaEval.logic.ts
    import * as logic from "./OpaEval.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import { Button, Input, InputGroup, InputGroupText } from '@sveltestrap/sveltestrap';
    import Operation from '$lib/Operation.svelte';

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
        <InputGroupText style="width: 8em;">Policy</InputGroupText>
        <Input
            type="text"
            bind:value={options.policy}
            placeholder="__policy__"
            oninput={edit}
            data-testid="@dumbo/OpaEval-policy"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">JSON</InputGroupText>
        <Input
            type="text"
            bind:value={options.json}
            placeholder="__json__"
            oninput={edit}
            data-testid="@dumbo/OpaEval-json"
        />
        <InputGroupText style="width: 8em;">Index</InputGroupText>
        <Input
            type="number"
            bind:value={options.idx}
            placeholder="1"
            oninput={edit}
            data-testid="@dumbo/OpaEval-json"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Key</InputGroupText>
        <Input
            type="text"
            bind:value={options.key}
            placeholder="data"
            oninput={edit}
            data-testid="@dumbo/OpaEval-key"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Policy Name</InputGroupText>
        <Input
            type="text"
            bind:value={options.policy_name}
            placeholder="policy"
            oninput={edit}
            data-testid="@dumbo/OpaEval-policy_name"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Output</InputGroupText>
        <Input
            type="text"
            bind:value={options.output_predicate}
            placeholder="__opa_eval__"
            oninput={edit}
            data-testid="@dumbo/OpaEval-output_predicate"
        />
        <Button
            outline={!options.allow}
            onclick={() => {
                options.allow = !options.allow;
                edit();
            }}>Allow</Button
        >
    </InputGroup>
</Operation>
