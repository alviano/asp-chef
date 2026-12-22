<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {LLMs} from "$lib/operations/@LLMs/llms";

    const operation = "@LLMs/Register API Key";
    export const default_extra_options = {
        server: Option(LLMs.DEFAULT_SERVER(), "The LLM server URL to register the key for", "string"),
    };

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        return input;
    });

</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {Utils} from "$lib/utils";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let api_key = $state.raw('');

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function register_in_session_storage() {
        LLMs.add_api_key_in_session_storage(options.server, api_key);
        Utils.snackbar("LLMs API key registered in session storage!");
    }

    function register_in_local_storage() {
        LLMs.add_api_key_in_local_storage(options.server, api_key)
        LLMs.add_api_key_in_session_storage(options.server, api_key);
        Utils.snackbar("LLMs API key registered in local storage!");
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div >
            <InputGroup>
                <InputGroupText style="width: 7em;">Server</InputGroupText>
                <Input type="text"
                    bind:value={options.server}
                    placeholder={LLMs.DEFAULT_SERVER()}
                    oninput={edit}
                />
            </InputGroup>
            <InputGroup>
                <InputGroupText style="width: 7em;">Api Key</InputGroupText>
                <Input type="password"
                    bind:value={api_key}
                    placeholder="gsk_...."
                />
            </InputGroup>
            <Button block color="primary" onclick={register_in_session_storage} disabled={!options.server || !api_key}>Enable for this session only</Button>
            <Button block color="danger" onclick={register_in_local_storage} disabled={!options.server || !api_key}>Enable and register permanently (in Local Storage)</Button>
        </div>
    {/snippet}
</Operation>
