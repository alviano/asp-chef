<script module>
    // the logic of the operation is in Lua@-terms.logic.ts
    import * as logic from "./Lua@-terms.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;

    // colors of the editor
    import {StreamLanguage} from "@codemirror/language";
    import {lua} from "@codemirror/legacy-modes/mode/lua";

    const extensions = [StreamLanguage.define(lua)];
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Options from "$lib/Options.svelte";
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

    const fields = [
        {key: 'encode_predicate', label: 'Predicate', help: "Wraps the encoded definitions", placeholder: 'encode predicate', testid: 'Lua-encode-predicate'},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="Lua-content">
        <CodeMirror bind:value={options.content}
                    placeholder="One or more lines..."
                    lineWrapping={true}
                    {extensions}
                    onchange={edit}
        />
        <pre class="d-test">{options.content}</pre>
    </div>
    <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
