<script module>
    // the logic of the operation is in ChatCompletion.logic.ts
    import * as logic from "./ChatCompletion.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {LLMs} from "$lib/operations/@LLMs/llms";
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";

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
        <InputGroupText style="width: 8em;">Configuration</InputGroupText>
        <Input type="text"
               bind:value={options.config}
               placeholder="__config__"
               oninput={edit}
               data-testid="@LLMs/ChatCompletion-config"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Messages</InputGroupText>
        <Input type="text"
               bind:value={options.message}
               placeholder="__message__"
               oninput={edit}
               data-testid="@LLMs/ChatCompletion-messages"
        />
        <Button outline={!options.echo_message} onclick={() => { options.echo_message = !options.echo_message; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">System role</InputGroupText>
        <Input type="text"
               bind:value={options.system}
               placeholder="__system__"
               oninput={edit}
               data-testid="@LLMs/ChatCompletion-system-role"
        />
        <Button outline={!options.echo_system} onclick={() => { options.echo_system = !options.echo_system; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">User role</InputGroupText>
        <Input type="text"
               bind:value={options.user}
               placeholder="__user__"
               oninput={edit}
               data-testid="@LLMs/ChatCompletion-user-role"
        />
        <Button outline={!options.echo_user} onclick={() => { options.echo_user = !options.echo_user; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Assistant role</InputGroupText>
        <Input type="text"
               bind:value={options.assistant}
               placeholder="__assistant__"
               oninput={edit}
               data-testid="@LLMs/ChatCompletion-assistant-role"
        />
        <Button outline={!options.echo_assistant} onclick={() => { options.echo_assistant = !options.echo_assistant; edit(); }}>Echo</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Output</InputGroupText>
        <Input type="text"
               bind:value={options.output}
               placeholder="__base64__"
               oninput={edit}
               data-testid="@LLMs/ChatCompletion-output"
        />
    </InputGroup>
</Operation>