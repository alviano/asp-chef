<script module>
    // the logic of the operation is in Encode.logic.ts
    import * as logic from "./Encode.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;

    // editor languages (UI only)
    import { json } from '@codemirror/lang-json';
    import { python } from '@codemirror/lang-python';
    import { javascript } from '@codemirror/lang-javascript';

    const languages = new Map();
    languages.set('', null);
    languages.set('JavaScript', javascript());
    languages.set('JSON', json());
    languages.set('Python', python());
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
               placeholder="predicate"
               oninput={edit}
        />
        <InputGroupText>Language</InputGroupText>
        <Input type="select"
               bind:value={options.language}
               placeholder="language"
               onchange={edit}
        >
            {#each languages.keys() as language}
                <option value={language}>{language}</option>
            {/each}
        </Input>
    </InputGroup>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="Encode-content">
        <CodeMirror bind:value={options.content}
                    placeholder={`One or more lines...`}
                    lineWrapping={true}
                    extensions={options.language && languages.has(options.language) ? [languages.get(options.language)] : []}
                    onchange={edit}
        />
        <pre class="d-test">{options.content}</pre>
    </div>
</Operation>
