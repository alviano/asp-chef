<script module>
    // the logic of the operation is in Config.logic.ts
    import * as logic from "./Config.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import { LLMs } from '$lib/operations/@LLMs/llms';
    import {Recipe} from "$lib/recipe";
    import { Input, InputGroup, InputGroupText } from '$lib/ui';
    import Operation from '$lib/Operation.svelte';
    import ServerModelInput from './+ServerModelInput.svelte';
    import UnlistedModel from './+UnlistedModel.svelte';

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let model_field;
    let other_models = $state.raw();     // those of the server, if the model in use is not there

    function choose_model(model) {
        options.model = model;
        edit();
    }

    function edit() {
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 7em;">Server</InputGroupText>
        <Input
            type="text"
            bind:value={options.server}
            placeholder={LLMs.DEFAULT_SERVER()}
            oninput={() => { options.server_type = LLMs.type_of_server(options.server, options.server_type); edit(); }}
            data-testid="@LLMs/Config-server"
        />
        <InputGroupText style="width: 4em;">Type</InputGroupText>
        <Input
            type="select"
            bind:value={options.server_type}
            onchange={edit}
            data-testid="@LLMs/Config-server-type"
        >
            {#each LLMs.SERVER_TYPES() as type (type)}
                <option>{type}</option>
            {/each}
        </Input>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Endpoint</InputGroupText>
        <Input
            type="text"
            bind:value={options.endpoint}
            placeholder="/chat/completions"
            oninput={edit}
            data-testid="@LLMs/Config-endpoint"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Model</InputGroupText>
        <ServerModelInput bind:this={model_field} bind:unlisted={other_models} value={options.model} server={options.server} endpoint={options.endpoint} placeholder="llamaX.Y:70b"
                          onchoose={choose_model} testid="@LLMs/Config-model" />
    </InputGroup>
    {#if other_models}
        <UnlistedModel model={options.model} server={options.server} models={other_models} onchoose={choose_model} ongo={() => model_field.go()} />
    {/if}
    <InputGroup>
        <InputGroupText style="width: 7em;">Temperature</InputGroupText>
        <Input
            type="number"
            bind:value={options.temperature}
            min={0}
            max={100}
            step={1}
            placeholder="percentage"
            oninput={edit}
            data-testid="@LLMs/Config-temperature"
        />
        <InputGroupText>%</InputGroupText>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Predicate</InputGroupText>
        <Input
            type="text"
            bind:value={options.predicate}
            placeholder="__llms_config__"
            oninput={edit}
            data-testid="@LLMs/Config-predicate"
        />
    </InputGroup>
</Operation>
