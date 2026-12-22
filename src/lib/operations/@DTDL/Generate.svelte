<script module>
    import { Option, Recipe } from '$lib/recipe';
    import { Base64 } from 'js-base64';
    import { Utils } from '$lib/utils.js';

    const operation = '@DTDL/Generate';
    const default_extra_options = {
        mode: Option("llm", "", "string"), // 'llm', 'template', 'schema'
        predicate: Option("__base64__", "Predicate containing the natural language query (a Base64-encoded string)", "predicate_name"),
		predicate_config: Option("__llms_config__", "Predicate containing the LLMs configuration (a Base64-encoded string)", "predicate_name"),
		echo: Option(false, "Whether to keep the query atoms in the output", "boolean"),
		dtdl: Option("", "DTDL sent to the pipeline: added to every model, Base64-encoded in the predicate", "string")
    };
    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            await listeners.get(id)(input);
        } catch (error) {
            /* component not mounted, possibly because of headless mode */
        }
        if (!options.dtdl) {
            return input;
        }
        const res = [];
        try {
            const atom = Utils.parse_atom(`${options.predicate}("${Base64.encode(options.dtdl)}")`);
            input.forEach(part => res.push([...part, atom]));
        } catch (error) {
            Recipe.set_errors_at_index(index, error, res);
        }
        return res;
    });
</script>

<script>
    import Operation from '$lib/Operation.svelte';
    import { onMount, onDestroy } from 'svelte';
    import GenerateView from './+Generate.svelte';

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let inputData = $state.raw([]);

    onMount(() => {
        listeners.set(id, (input) => {
            inputData = input;
        });
    });

    onDestroy(() => {
        listeners.set(id, null);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div >
            {#key inputData}
                <GenerateView {id} {inputData} bind:options {index} />
            {/key}
        </div>
    {/snippet}
</Operation>
