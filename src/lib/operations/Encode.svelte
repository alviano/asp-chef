<script module>
    // the logic of the operation is in Encode.logic.ts
    import * as logic from "./Encode.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;

    // editor languages (UI only)
    import { asp } from '$lib/asp_language';
    import { asp_completion } from '$lib/asp_completion';
    import { json } from '@codemirror/lang-json';
    import { python } from '@codemirror/lang-python';
    import { javascript } from '@codemirror/lang-javascript';

    const languages = new Map();
    languages.set('', null);
    languages.set('ASP', [asp, asp_completion()]);
    languages.set('JavaScript', javascript());
    languages.set('JSON', json());
    languages.set('Python', python());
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
        {key: 'predicate', label: 'Predicate', help: "Wraps the encoded content", placeholder: 'predicate', testid: 'Encode-predicate'},
        {key: 'language', label: 'Language', help: "Only for the colors and the suggestions of the editor", choices: [...languages.keys()].map(language => [language, language || 'Plain text'])},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div style="height: {options.height}px; overflow-y: auto" data-testid="Encode-content">
        <CodeMirror bind:value={options.content}
                    placeholder="One or more lines..."
                    lineWrapping={true}
                    extensions={options.language && languages.has(options.language) ? [languages.get(options.language)] : []}
                    onchange={edit}
        />
        <pre class="d-test">{options.content}</pre>
    </div>
    <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>
