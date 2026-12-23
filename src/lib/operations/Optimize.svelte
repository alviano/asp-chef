<script module>
    // the logic of the operation is in Optimize.logic.ts
    import * as logic from "./Optimize.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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
        <InputGroupText>Decode</InputGroupText>
        <Input type="text"
               bind:value={options.decode_predicate}
               oninput={edit}
               data-testid="Optimize-decode-predicate"
        />
        <Button outline={!options.echo_encoded_content} onclick={() => { options.echo_encoded_content = !options.echo_encoded_content; edit(); }}>Echo</Button>
        <Button outline={!options.input_as_constraints} onclick={() => { options.input_as_constraints = !options.input_as_constraints; edit(); }}>Use constraints</Button>
    </InputGroup>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="Optimize-rules">
        <CodeMirror bind:value={options.rules}
                    placeholder={`One or more ASP rules...`}
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.rules}</pre>
    </div>
    <InputGroup>
        <InputGroupText>Costs</InputGroupText>
        <Input type="text"
               bind:value={options.cost_predicate}
               oninput={edit}
               data-testid="Optimize-cost-predicate"
        />
        <InputGroupText># of models</InputGroupText>
        <Input type="number"
               bind:value={options.number}
               min="0"
               oninput={edit}
               data-testid="Optimize-models"
        />
        <Button outline={!options.raises} onclick={() => { options.raises = !options.raises; edit(); }}>Raise error</Button>
    </InputGroup>
</Operation>
