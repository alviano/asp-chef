<script module>
    import {Option, Recipe} from "$lib/recipe";

    const operation = "Select Model";
    export const default_extra_options = {
        model_index: Option(1, "The index of the model to select (1-based)", "number"),
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            listeners.get(id)(input);
        } catch (error) { /* component not mounted, possibly because of headless mode */ }
        if (options.model_index <= input.length) {
            return [input[options.model_index - 1]];
        }
        throw('Error: invalid index ' + options.model_index);
    });
</script>

<script>
    import {Input} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let number_of_models = $state.raw(options ? options.model_index : 100);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        listeners.set(id, (input) => {
            number_of_models = input.length;
        });
    });

    onDestroy(() => {
        listeners.delete(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div class="m-3" >
            <Input type="range"
                   min={1}
                   max={number_of_models}
                   bind:value={options.model_index}
                   onchange={edit}
                   />
            <code class="float-end">
                model {options.model_index} of {number_of_models}
            </code>
        </div>
    {/snippet}
</Operation>
