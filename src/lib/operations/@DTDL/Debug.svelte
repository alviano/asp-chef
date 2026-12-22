<script module>
    import { Option, Recipe } from '$lib/recipe';
    import { Base64 } from 'js-base64';
    import { Utils } from '$lib/utils.js';
    import { LLMs } from '$lib/operations/@LLMs/llms';

    const operation = '@DTDL/Debug';
    export const default_extra_options = {
        predicate: Option("__base64__", "Predicate containing the Markdown content (a Base64-encoded string)", "predicate_name"),
        prefix: Option('', "Prefix to add to all output lines (e.g., for better formatting in the console)", "string"),
    };
    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            await listeners.get(id)(input);
        } catch (error) {
            /* component not mounted, possibly because of headless mode */
        }
        return options.echo
            ? input
            : input.map((model) => model.filter((atom) => atom.predicate !== options.predicate));
    });
</script>

<script>
    import Operation from '$lib/Operation.svelte';
    import { onMount, onDestroy } from 'svelte';
    import DebugView from './+Debug.svelte';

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
                <DebugView {inputData} bind:options {index} />
            {/key}
        </div>
    {/snippet}
</Operation>
