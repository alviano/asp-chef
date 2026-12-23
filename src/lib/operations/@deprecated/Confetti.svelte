<script module>
    // the logic of the operation is in Confetti.logic.ts
    import * as logic from "./Confetti.logic";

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
        <InputGroupText>Configuration</InputGroupText>
        <Input type="text"
               bind:value={options.config_predicate}
               placeholder="predicate"
               oninput={edit}
        />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
    </InputGroup>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="Confetti-code">
        <CodeMirror bind:value={options.config}
                    placeholder={`A JSON configuration object...`}
                    lineWrapping={true}
                    onchange={edit}
        />
        <pre class="d-test">{options.config}</pre>
    </div>
</Operation>
