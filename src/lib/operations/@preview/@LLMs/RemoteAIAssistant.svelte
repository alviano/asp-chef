<script module>
    import { Recipe } from "$lib/recipe";
    import { LLMs } from "$lib/operations/@LLMs/llms";
    import { Utils } from "$lib/utils";
    import { AIAssistantUtils } from "./ai_assistant";
    import {ui} from "$lib/state.svelte";

    // the logic of the operation is in RemoteAIAssistant.logic.ts
    import * as logic from "./RemoteAIAssistant.logic";
    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;

</script>

<script>
    import { Button, Input, InputGroup, InputGroupText, Collapse } from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import AIAssistantChat from "./+AIAssistant.svelte";
    import {onDestroy, tick} from "svelte";
    import {recipe} from "$lib/stores";
    import {secrets_of} from "$lib/core/secrets";
    import {describe_operations, find_help, recipe_context} from "./assistant_context";
    import {operations_list, request_messages, without_thoughts} from "./local_assistant_prompt";
    import {paced} from "./chat_view";
    import {RemoteError, host_of, needs_key, read_answer, send} from "./remote_llm";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    // the models that arrive: sent only if the user wants
    let arrived;
    $effect(() => Recipe.show_in_view(id, models => { arrived = models; }));

    // a key is registered by another ingredient, or in another tab
    let looked = $state.raw(0);
    const missing_key = $derived.by(() => {
        void looked;
        void $recipe;
        return needs_key(options) && !LLMs.has_api_key(options.server);
    });

    let isTuningOpen = $state.raw(false);
    let messages = $state([]);
    let userInput = $state.raw("");
    let isGenerating = $state.raw(false);
    let isSystemWorking = $state.raw(false);
    let interactionCount = $state.raw(0);
    let chatContainer = $state();
    let isUserScrolling = $state.raw(false);
    let editingIndex = $state.raw(-1);
    let editingContent = $state.raw("");
    let abortController = $state.raw(null);

    function editMessage(index) {
        ({ editingIndex, editingContent } = cl.editMessage(index));
    }
    function deleteMessage(index) {
        if (isGenerating) return;
        ({ messages, editingIndex, editingContent } = cl.deleteMessage(index, editingIndex));
    }
    function cancelEdit() {
        editingIndex = -1;
        editingContent = "";
    }
    async function saveEdit() {
        if (isGenerating) return;
        ({ messages, editingIndex, editingContent } = cl.saveEdit(editingIndex, editingContent));
    }

    function edit() { Recipe.edit_operation(id, index, options); }

    function clear_messages() {
        abortController?.abort();
        abortController = null;
        messages = [];
        cancelEdit();
        isGenerating = false;
        isSystemWorking = false;
    }

    onDestroy(() => abortController?.abort());

    async function send_message() {
        const result = await cl.send_message();
        if (result) {
            ({ messages, userInput, interactionCount } = result);
            await generate_response();
        }
    }

    let descriptions;
    let data_to;        // the server that can have the input and the models, and whether the user wants (the option can come with a recipe)

    async function can_send_data() {
        if (!options.send_data) {
            return false;
        }
        if (data_to?.server !== options.server) {
            const {server} = options;
            data_to = {server, wanted: await Utils.ask(`This recipe sends also its input, and the models that arrive to the assistant, to ${host_of(server)}. Press OK to send them, or Cancel to ask without them.`)};
        }
        return data_to.wanted;
    }

    let accepted_secrets = '';      // the user sends them anyway: not asked at every question

    /** Whether the user accepts to send what looks like a key to the server. */
    async function check_secrets(how_many, send_data, errors) {
        /** @type {[string, unknown][]} */
        const parts = [
            ['the chat', messages.map(({content}) => content)],
            ['the errors', errors],
            ...(send_data ? Object.entries({'the input': ui.recipe_input, 'the models': arrived?.slice(0, 3)}) : []),
            ...Object.entries(Object.fromEntries($recipe.slice(index - how_many, index).map((ingredient, i) =>
                [`#${index - how_many + i + 1}. ${ingredient.operation}`, ingredient.options]))),
        ];
        const found = secrets_of(parts, Utils.saved_keys());
        const list = found.map(({what, where}) => `${what} in ${where}`).join(', ');
        const accepted = `${options.server} ${list}`;
        if (list === '' || accepted === accepted_secrets) {
            return true;
        }
        if (await Utils.ask(`There seems to be ${list}. Press OK to send it to ${host_of(options.server)} with the recipe, or Cancel to take it out first.`)) {
            accepted_secrets = accepted;
            return true;
        }
        return false;
    }

    /** The answer to the messages, with less of the recipe if the server says that they are too many. */
    async function start_answer(api_key, signal) {
        descriptions ??= await describe_operations();
        const help = await find_help(messages.at(-2)?.content ?? '', descriptions);
        const {how_many, input, models, ...context} = recipe_context(index, options.context_ingredients, arrived);
        const send_data = await can_send_data();
        if (!await check_secrets(how_many, send_data, context.errors)) {
            throw new RemoteError('Nothing was sent.');
        }
        let last_length = Infinity;
        let refusal;
        for (let scale = 1; ; scale /= 2) {
            const {messages: request, shortened} = await request_messages({
                ...context,
                ...(send_data ? {input, models} : {models: null}),
                system: `${options.system_prompt}\n\n### AVAILABLE OPERATIONS\n\nThis is the operation list: it is available, do not request it. Use only the options that are listed, with their exact names.\n\n${operations_list(descriptions, operation => Recipe.operation_options(operation))}`,
                history: messages.slice(0, -1),
                help,
                context_size: 100000,       // the servers do not tell it
                max_tokens: options.max_tokens,
                scale,
            });
            const length = JSON.stringify(request).length;
            if (length === last_length && scale > 0.02) {
                continue;       // the same request would be refused again
            }
            if (scale <= 0.02) {
                throw refusal;
            }
            last_length = length;
            try {
                return {response: await send(options, api_key, request, signal), shortened};
            } catch (error) {
                refusal = error;
                if (!error.too_long) {
                    throw error;
                }
            }
        }
    }

    async function generate_response() {
        if (isGenerating) return;

        isGenerating = true;
        const controller = abortController = new AbortController();
        const {signal} = controller;
        const change = changes => {
            if (!signal.aborted && messages.length > 0) {
                messages = [...messages.slice(0, -1), {...messages.at(-1), ...changes}];
            }
        };

        let stop_showing;       // what is still to be shown, before the error under it
        try {
            const asked = new Set();        // by the model, for this question
            for (let go_on = true; go_on && !signal.aborted;) {
                go_on = false;
                messages = [...messages, { role: "assistant", content: "", showThinking: false }];
                const api_key = needs_key(options) || LLMs.has_api_key(options.server)
                    ? await LLMs.access_api_key(options.server, Utils.ask).catch(reason => { throw new RemoteError(String(reason)); })
                    : undefined;
                const {response, shortened} = await start_answer(api_key, signal);
                isSystemWorking = false;

                let thoughts = "";
                let answer = "";
                let reason;
                let ended = false;
                const shown = paced(content => {
                    change({content});
                    tick().then(() => {
                        if (chatContainer && !isUserScrolling) {
                            chatContainer.scrollTop = chatContainer.scrollHeight;
                        }
                    });
                });
                stop_showing = shown.flush;
                for await (const piece of read_answer(response)) {
                    reason = piece.reason ?? reason;
                    ended ||= piece.ended === true;
                    thoughts += piece.thought ?? "";
                    answer += piece.text ?? "";
                    if (piece.text || piece.thought) {
                        shown.set((thoughts ? `<think>${thoughts}${answer.trim() ? "</think>" : ""}` : "") + answer);
                    }
                }
                shown.flush();
                if (signal.aborted) break;

                const toolCall = AIAssistantUtils.parseAssistantToolCall(answer);
                if (toolCall) {
                    const again = asked.has(JSON.stringify(toolCall));
                    asked.add(JSON.stringify(toolCall));
                    const allowed = again || toolCall.type !== 'input' || await can_send_data()
                        || await Utils.ask(`The assistant asks for the lines ${toolCall.start}-${toolCall.end} of the input. Send them to ${host_of(options.server)}?`);
                    const result = again
                        ? {...await AIAssistantUtils.confirmToolStep(interactionCount), systemMessage: {role: 'user', content: 'SYSTEM: The answer to this request is above: do not repeat it.', collapsed: true}}
                        : allowed
                        ? await AIAssistantUtils.handleAssistantToolCall(toolCall, interactionCount, ui.recipe_input, false)
                        : {interactionCount, systemMessage: {role: 'user', content: 'SYSTEM: The user does not send the input: answer without it.', collapsed: true}};
                    if (signal.aborted) break;
                    if (result && !result.stop) {
                        interactionCount = result.interactionCount;
                        isSystemWorking = true;
                        messages = [...messages, result.systemMessage];
                        go_on = true;
                    }
                    continue;
                }
                const notes = [
                    /length|max_tokens/.test(reason) && 'The answer is not complete: it reached “Max output”, which includes the reasoning.',
                    !reason && !ended && 'The connection was closed before the server said that the answer is complete.',
                    /content_filter/.test(reason) && 'The server stopped the answer with its content filter.',
                    shortened && 'Not everything fits in one request to the server: long texts of the recipe, or the first messages, were left out.',
                ].filter(Boolean);
                change({
                    ...(notes.length > 0 ? {note: notes.join(' ')} : {}),
                    ...(without_thoughts(answer) === '' ? {error: notes[0] ?? 'The model gave no answer: try again, or with other words.'} : {}),
                });
            }
        } catch (error) {
            stop_showing?.();
            if (!signal.aborted) {
                console.warn("The assistant could not answer:", error);
                change({error: error instanceof RemoteError ? error.message : `The answer was interrupted: ${error?.message ?? error}`});
            }
        } finally {
            looked++;
            if (abortController === controller) {       // otherwise the chat was cleared, and maybe another answer started
                if (messages.at(-1)?.role === 'assistant' && messages.at(-1).content === '' && !messages.at(-1).error) {
                    messages = messages.slice(0, -1);       // stopped before the first word
                }
                isGenerating = false;
                isSystemWorking = false;
                abortController = null;
            }
        }
    }
    let cl = $derived(AIAssistantUtils.common_logic(messages, userInput, isGenerating, interactionCount, generate_response));
</script>

<style>
    .input-row {
        display: grid;
        grid-template-columns: 1fr 100px;
        gap: 10px;
        align-items: start;
    }

    .status-pill {
        font-size: 0.7rem;
        letter-spacing: 0.5px;
        text-transform: uppercase;
    }
</style>

<svelte:window onfocus={() => looked++} />

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div data-theme="chef" class="paper p-3 border-0 rounded-3 bg-white shadow-sm overflow-hidden" style="border: 1px solid #e2e8f0 !important;">

        <div class="mb-3 p-2 bg-light border rounded-pill d-flex justify-content-between align-items-center px-3">
            <div class="d-flex align-items-center gap-2">
                <div class="rounded-circle {missing_key ? 'bg-secondary' : 'bg-success'}" style="width: 8px; height: 8px"></div>
                <span class="small fw-bold text-muted status-pill" data-testid="RemoteAIAssistant-status">{missing_key ? 'No API key for' : 'Questions go to'} {host_of(options.server)}</span>
            </div>
            <span class="badge rounded-pill bg-white text-dark border shadow-sm px-3" style="font-size: 0.75rem;">
                {options.model}
            </span>
        </div>

        <div class="d-flex gap-2 mb-3">
            <InputGroup size="sm" class="shadow-sm rounded">
                <InputGroupText class="bg-white border-end-0">🌐</InputGroupText>
                <Input type="text" bind:value={options.model} oninput={edit} disabled={isGenerating} class="border-start-0 border-end-0" placeholder="Model ID..."/>
                <Button color="outline-secondary" size="sm" class="rounded-end shadow-sm" onclick={() => isTuningOpen = !isTuningOpen}>⚙️ Settings</Button>
            </InputGroup>
        </div>

        {#if missing_key}
            <div class="alert alert-warning small mb-3" role="alert">Add the key of {options.server} with <strong>@LLMs/Register API Key</strong>.</div>
        {/if}

        <Collapse isOpen={isTuningOpen}>
            <div class="p-3 mb-3 border rounded-3 bg-white shadow-inner" style="border-style: dashed !important; border-color: #cbd5e0 !important;">
                <div class="row g-3">
                    <div class="col-6">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>SERVER TYPE</span>
                        </label>
                        <Input type="select" bind:value={options.server_type} onchange={edit}>
                            {#each LLMs.SERVER_TYPES() as type (type)}<option value={type}>{type}</option>{/each}
                        </Input>
                    </div>
                    <div class="col-6">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>SERVER URL</span>
                        </label>
                        <Input type="text" bind:value={options.server} oninput={edit} placeholder="https://api.groq.com/openai/v1" />
                    </div>
                    <div class="col-12 mt-2">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>ENDPOINT</span>
                        </label>
                        <Input type="text" bind:value={options.endpoint} oninput={edit} placeholder="chat/completions" />
                    </div>
                    <div class="col-6 mt-2">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>HEAT (TEMP)</span>
                            <span>{options.temperature}%</span>
                        </label>
                        <input type="range" class="form-range" min="0" max="100" step="1" bind:value={options.temperature} onchange={edit} />
                    </div>
                    <div class="col-6 mt-2">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>MAX OUTPUT</span>
                            <span>{options.max_tokens}</span>
                        </label>
                        <input type="range" class="form-range" min="64" max="16384" step="64" bind:value={options.max_tokens} onchange={edit} />
                    </div>
                    <div class="col-12 mt-2">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>CONTEXT INGREDIENTS (steps above this one - 0 for all)</span>
                            <span>{options.context_ingredients}</span>
                        </label>
                        <input type="range" class="form-range" min="0" max={index} step="1" bind:value={options.context_ingredients} onchange={edit} />
                    </div>
                    <div class="col-12 mt-2">
                        <label class="small fw-bold text-muted d-flex align-items-center gap-2 mb-1">
                            <input type="checkbox" class="form-check-input" checked={options.thinking === true} onchange={(event) => { options.thinking = event.currentTarget.checked; edit(); }} />
                            <span>THINK BEFORE ANSWERING (slower; otherwise as little as the server allows)</span>
                        </label>
                    </div>
                    <div class="col-12 mt-2">
                        <label class="small fw-bold text-muted d-flex align-items-center gap-2 mb-1">
                            <input type="checkbox" class="form-check-input" checked={options.send_data === true} onchange={(event) => { options.send_data = event.currentTarget.checked; data_to = {server: options.server, wanted: true}; edit(); }} />
                            <span>SEND ALSO THE INPUT AND THE MODELS THAT ARRIVE (the recipe is always sent)</span>
                        </label>
                    </div>
                    <div class="col-12 mt-2">
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>HEIGHT (PX)</span>
                            <span>{options.height}</span>
                        </label>
                        <input type="range" class="form-range" min="200" max="1000" step="50" bind:value={options.height} onchange={edit} />
                    </div>
                    <div class="col-12 mt-2">
                        <InputGroup size="sm" class="mb-3 shadow-sm rounded overflow-hidden">
                            <InputGroupText class="bg-dark text-white border-0"><small class="fw-bold px-1">SYSTEM</small></InputGroupText>
                            <Input type="textarea" bind:value={options.system_prompt} oninput={edit} rows={5} disabled={isGenerating} class="border-0 bg-light" style="resize: none;" />
                        </InputGroup>
                    </div>
                </div>
            </div>
        </Collapse>

        <div class="position-relative">
            {#if isSystemWorking}
                <div class="position-absolute top-0 start-50 translate-middle-x mt-2 z-index-20">
                    <div class="badge rounded-pill bg-info text-white shadow-sm p-2 px-3 d-flex align-items-center gap-2 animate-pulse" style="z-index: 100;">
                        <div class="spinner-border spinner-border-sm" role="status"></div>
                        <span class="small fw-bold">SYSTEM IS FETCHING DOCUMENTATION...</span>
                    </div>
                </div>
            {/if}

            <AIAssistantChat
                bind:messages
                {isGenerating}
                bind:editingIndex
                bind:editingContent
                bind:chatContainer
                bind:isUserScrolling
                onEditMessage={editMessage}
                onDeleteMessage={deleteMessage}
                onCancelEdit={cancelEdit}
                onSaveEdit={saveEdit}
                height={options.height}
            />

            <div class="input-row align-items-stretch">
                <div class="bg-white border rounded-3 p-1 shadow-sm d-flex align-items-center">
                    <Input type="textarea" bind:value={userInput} placeholder="Ask your Remote Sous-Chef..."
                        class="border-0 shadow-none bg-transparent"
                        style="max-height: 150px; min-height: 50px; resize: none; width: 100%;"
                        disabled={isGenerating}
                        onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send_message(); } }} />
                </div>

                <div class="d-flex flex-column gap-1 justify-content-between">
                    {#if isGenerating}
                        <Button color="danger" class="rounded-3 shadow-sm fw-bold w-100" style="height: 50px;" onclick={() => abortController?.abort()}>STOP</Button>
                    {:else}
                        <Button color="success" class="rounded-3 shadow-sm fw-bold w-100" style="height: 50px;" onclick={send_message} disabled={!userInput.trim() || isGenerating}>
                            SEND
                        </Button>
                    {/if}
                    <div class="d-flex flex-column align-items-center mt-1">
                        <Button color="link" size="sm" class="text-muted text-decoration-none fw-bold p-0" style="font-size: 0.7rem;" onclick={clear_messages}>CLEAR</Button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</Operation>