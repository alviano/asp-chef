<script module>
    // the logic of the operation is in ChatCompletion.logic.ts
    import * as logic from "./ChatCompletion.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";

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
        {key: 'config', label: 'Configuration', help: "Its atoms contain the configuration of the server", placeholder: '__config__', testid: '@LLMs/ChatCompletion-config'},
        {key: 'message', label: 'Messages', help: "Its atoms contain the messages", placeholder: '__message__', testid: '@LLMs/ChatCompletion-messages'},
        {key: 'echo_message', label: 'Keep messages', help: "Leaves the messages in the output"},
        {key: 'system', label: 'System role', help: "Its atoms contain the text for the system", placeholder: '__system__', testid: '@LLMs/ChatCompletion-system-role'},
        {key: 'echo_system', label: 'Keep text for system', help: "Leaves the text for the system in the output"},
        {key: 'user', label: 'User role', help: "Its atoms contain the text of the user", placeholder: '__user__', testid: '@LLMs/ChatCompletion-user-role'},
        {key: 'echo_user', label: 'Keep text of user', help: "Leaves the text of the user in the output"},
        {key: 'assistant', label: 'Assistant role', help: "Its atoms contain the text of the assistant", placeholder: '__assistant__', testid: '@LLMs/ChatCompletion-assistant-role'},
        {key: 'echo_assistant', label: 'Keep text of assistant', help: "Leaves the text of the assistant in the output"},
        {key: 'output', label: 'Output', help: "Wraps the answer, encoded", placeholder: '__base64__', testid: '@LLMs/ChatCompletion-output'},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
</Operation>