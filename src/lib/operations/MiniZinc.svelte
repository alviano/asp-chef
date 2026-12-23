<script module>
    // the logic of the operation is in MiniZinc.logic.ts
    import * as logic from "./MiniZinc.logic";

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
        <InputGroupText>Input</InputGroupText>
        <Input type="text"
               bind:value={options.input_predicate}
               placeholder="input predicate"
               oninput={edit}
               data-testid="MiniZinc-input-predicate"
        />
        <InputGroupText>Decode</InputGroupText>
        <Input type="text"
               bind:value={options.decode_predicate}
               placeholder="decode predicate"
               oninput={edit}
               data-testid="MiniZinc-decode-predicate"
        />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
    </InputGroup>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="MiniZinc-model">
        <CodeMirror bind:value={options.model}
                    placeholder={`MiniZinc model...`}
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.model}</pre>
    </div>
    <InputGroup>
        <InputGroupText># of solutions</InputGroupText>
        <Input type="number"
               bind:value={options.number}
               min="0"
               oninput={edit}
               data-testid="MiniZinc-number"
        />
        <InputGroupText>Output predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="output predicate"
               oninput={edit}
               data-testid="MiniZinc-output-predicate"
        />
    </InputGroup>
</Operation>
