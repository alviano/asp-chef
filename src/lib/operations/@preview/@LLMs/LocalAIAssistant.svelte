<script module>
    // the logic of the operation is in LocalAIAssistant.logic.ts
    import * as logic from "./LocalAIAssistant.logic";
    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {ui} from "$lib/state.svelte";
    import {Recipe} from "$lib/recipe";
    import {AIAssistantUtils} from "./ai_assistant";
    import {describe_operations, find_help, recipe_context, requests_text} from "./assistant_context";
    import {LOCAL_SYSTEM_PROMPT, OLD_LOCAL_SYSTEM_PROMPT} from "./ai_assistant_options";
    import * as engine from "./local_engine";
    import {available_models as availableModels, kitchenState} from "./local_engine";
    import {explain} from "./local_model_errors";
    import {operations_list, request_messages, system_message, tool_call, clean_answer} from "./local_assistant_prompt";

    import { onMount, onDestroy, tick } from "svelte";
    import { Button, Icon, Progress } from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";
    import AssistantStatus from "./+AssistantStatus.svelte";
    import SystemPrompt from "./+SystemPrompt.svelte";
    import { Utils } from "$lib/utils";
    import {loop_watcher, paced} from "./chat_view";
    import {HOW_TO_SUGGEST, can_suggest} from "./suggested_ingredients";
    import ModelInput from "$lib/operations/@LLMs/+ModelInput.svelte";
    import AIAssistantChat from "./+AIAssistant.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let messages = $state([]);
    let userInput = $state.raw("");
    let isGeneratingLocally = $state.raw(false);
    let isSystemWorking = $state.raw(false);
    let pendingClear = false;
    let chatContainer = $state();
    let isUserScrolling = $state.raw(false);
    let editingIndex = $state.raw(-1);
    let editingContent = $state.raw("");

    let problem = $state.raw();     // why the model cannot be used: {message, instead}

    // the models that arrive, for the questions about them
    let arrived;    // undefined: not known
    $effect(() => Recipe.show_in_view(id, models => { arrived = models; }));

    function editMessage(index) {
        ({ editingIndex, editingContent } = cl.editMessage(index));
    }

    function deleteMessage(index) {
        if (isGeneratingLocally) return;
        ({ messages, editingIndex, editingContent } = cl.deleteMessage(index, editingIndex));
    }

    function cancelEdit() {
        editingIndex = -1;
        editingContent = "";
    }

    async function saveEdit() {
        if (isGeneratingLocally) return;
        ({ messages, editingIndex, editingContent } = cl.saveEdit(editingIndex, editingContent));
    }

    onMount(async () => {
        try {
            await engine.wake_worker();
        } catch (error) {
            problem = explain(error);
        }
    });

    onDestroy(() => {
        if (isGeneratingLocally) {
            engine.interrupt();
            engine.end_answer();
        }
    });

    // before the download of a model that cannot run; not at every change of the recipe, which gives new options
    const wanted_model = $derived(options?.model);
    let checked_model;
    $effect(() => {
        const model = wanted_model;
        engine.check_gpu(model).then(found => {
            if (model === wanted_model && (found || checked_model !== undefined)) {     // at the start, keep what the worker said
                problem = found;
            }
            checked_model = model;
        });
    });

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function selectModel(modelName) {
        options.model = modelName;
        edit();
    }

    const contextSize = $derived(engine.context_size_of(options?.model, options?.context_size ?? 8192));

    async function load_model() {
        if (!options?.model || $kitchenState.isLoading) return;

        const model = options.model;
        operations_described().catch(() => { descriptions = undefined; });      // meanwhile
        try {
            await engine.load(model, contextSize);
            problem = undefined;
            Utils.snackbar(`${model} is loaded and ready.`, {color: 'success'});
        } catch (error) {
            console.warn("The model could not be loaded:", error);
            problem = explain(error);
        }
    }

    function force_stop_global() {
        engine.interrupt();
        engine.end_answer();
        isGeneratingLocally = false;
    }

    let descriptions;
    const operations_described = () => descriptions ??= describe_operations();

    async function prepare_request(scale, help) {
        const prompt = !options.system_prompt || options.system_prompt === OLD_LOCAL_SYSTEM_PROMPT ? LOCAL_SYSTEM_PROMPT : options.system_prompt;
        const {seen, ...context} = recipe_context(index, options.context_ingredients, arrived);
        const request = await request_messages({
            ...context,
            system: `${system_message(prompt, operations_list(await operations_described()))}${can_suggest(options.model) ? `\n\n${HOW_TO_SUGGEST}` : ''}`,
            history: messages.slice(0, -1),
            help,
            context_size: $kitchenState.contextSize ?? contextSize,
            max_tokens: options.max_tokens,
            scale,
        });
        return {...request, seen: seen.with_limit(request.text_limit)};
    }

    /** The answer to the messages, with less of the recipe if they do not fit (only the model can count its tokens). */
    async function start_stream() {
        const help = await find_help(messages.at(-2)?.content ?? '', await operations_described(), index, 3);
        for (let scale = 1; ; scale /= 2) {
            const {messages: request, shortened, seen} = await prepare_request(scale, help);
            try {
                const response = await (await engine.connect()).chat.completions.create({
                    messages: request,
                    temperature: options.temperature,
                    top_p: options.top_p,
                    max_tokens: options.max_tokens,
                    repetition_penalty: options.repetition_penalty,
                    stream: true,
                    stop: ["@@STOP"],
                    ...(/^Qwen3/.test($kitchenState.activeModel) ? {extra_body: {enable_thinking: options.thinking === true}} : {}),
                });
                const chunks = response[Symbol.asyncIterator]();
                return {first: await chunks.next(), chunks, shortened, seen};     // the prompt is read before the first word
            } catch (error) {
                if (!explain(error).too_long || scale < 0.1) {
                    throw error;
                }
            }
        }
    }

    function last_message(changes) {
        messages[messages.length - 1] = {...messages[messages.length - 1], ...changes};
        messages = [...messages];
    }

    async function reset_service_worker() {
        Utils.confirm({
            message: "This will unregister the service worker and reload the page to fix stuck states. Continue?",
            onconfirm: async () => {
                if ("serviceWorker" in navigator) {
                    try {
                        const registrations = await navigator.serviceWorker.getRegistrations();

                        for (const registration of registrations) {
                            await registration.unregister();
                        }

                        Utils.snackbar("Service Worker reset. Reloading...");
                        setTimeout(() => window.location.reload(), 500);
                    } catch (e) {
                        console.error("Reset failed:", e);
                        Utils.snackbar("Reset failed: " + e.message, {color: 'error'});
                    }
                }
            }
        });
    }

    async function clear_messages() {
        messages = [];
        cancelEdit();
        pendingClear = true;

        if (isGeneratingLocally) {
            engine.interrupt();
        }

        if (!isGeneratingLocally) {
            pendingClear = false;
        }
    }

    /** `draft`: what the user was writing, if the question is another one. */
    async function send_message(draft = '') {
        if ($kitchenState.isBusy) return;     // also for another assistant, or in another tab
        const result = await cl.send_message();

        if (result) {
            messages = result.messages;
            userInput = draft;
            await generate_response();
        }
    }

    const MAX_STEPS = 3;        // requests for a question, then it has to answer

    async function generate_response() {
        if (!$kitchenState.activeModel || isGeneratingLocally || $kitchenState.isBusy) return;

        isGeneratingLocally = true;
        engine.start_answer();
        pendingClear = false;
        let lost = false;
        const names = Recipe.operations('');
        let stop_showing;       // what is still to be shown, before the error under it

        try {
            let steps = 0;      // the requests of the model, for this question
            for (let go_on = true; go_on;) {
                go_on = false;
                messages = [...messages, { role: "assistant", content: "", showThinking: false }];
                const {first, chunks, shortened, seen} = await start_stream();
                if (messages.length > 0) last_message({seen});
                isSystemWorking = false;

                let answer = "";
                let reason;
                const shown = paced(content => {
                    if (messages.length === 0) return;      // cleared
                    last_message({content});
                    tick().then(() => {
                        if (chatContainer && !isUserScrolling) {
                            chatContainer.scrollTop = chatContainer.scrollHeight;
                        }
                    });
                });
                stop_showing = shown.flush;
                const watch = loop_watcher();
                let loop;
                for (let {value, done} = first; !done && !pendingClear; {value, done} = await chunks.next()) {
                    reason = value.choices[0]?.finish_reason ?? reason;
                    const text = value.choices[0]?.delta?.content;
                    if (text && messages.length > 0) {
                        answer += text;
                        shown.set(answer);
                        if (loop === undefined) {
                            loop = watch(answer);
                            if (loop !== undefined) engine.interrupt();      // the other pieces come until it stops
                        }
                    }
                }
                shown.flush();
                if (pendingClear) {
                    await chunks.return?.();
                    break;
                }

                if (loop !== undefined) {
                    last_message({content: answer.slice(0, loop), error: 'The model started to repeat itself, and it was stopped: try with other words, or with a larger model.'});
                    break;
                }

                const request = reason === 'abort' ? null : tool_call(answer, names);
                if (request) {
                    steps++;
                    if (steps > MAX_STEPS + 1) {
                        last_message({error: 'The model keeps on asking for documentation, and does not answer: try with other words, or with a larger model.'});
                        break;
                    }
                    const {systemMessage} = steps > MAX_STEPS
                        ? {systemMessage: {role: 'user', content: 'SYSTEM: No more requests: answer now with what you have.', collapsed: true}}
                        : await AIAssistantUtils.handleAssistantToolCall(request, ui.recipe_input);
                    if (pendingClear) break;
                    last_message({step: requests_text([request]), collapsed: true});
                    isSystemWorking = true;
                    messages = [...messages, systemMessage];
                    go_on = true;
                    continue;
                }
                const notes = [
                    reason === 'length' && 'The answer is not complete: it reached “Longest answer”, or the end of the memory of the model.',
                    shortened && 'Not everything fits in the memory of the model: long texts of the recipe, or the first messages, were left out.',
                ].filter(Boolean);
                last_message({
                    content: clean_answer(answer),
                    ...(notes.length > 0 ? {note: notes.join(' ')} : {}),
                    ...(answer.trim() === '' && reason !== 'abort' ? {error: 'The model gave no answer: try again, or with other words.'} : {}),
                });
            }
        } catch (error) {
            stop_showing?.();
            console.warn("The assistant could not answer:", error);
            const {message, lost: is_lost} = explain(error);
            lost = is_lost === true;
            if (messages.length > 0) {
                last_message({error: message});
            }
            if (lost) {
                problem = {message};
            }
        } finally {
            isGeneratingLocally = false;
            isSystemWorking = false;
            engine.end_answer(lost);

            if (pendingClear) {
                messages = [];
                pendingClear = false;
            }
        }
    }
    let cl = $derived(AIAssistantUtils.common_logic(messages, userInput, isGeneratingLocally));

    const ready = $derived(!!$kitchenState.activeModel && $kitchenState.activeModel === options?.model && !$kitchenState.isLoading);

    const fields = $derived([
        {key: 'temperature', label: 'Temperature', help: "From 0 (always the most likely words) to 2", min: 0, max: 2, step: 0.1},
        {key: 'top_p', label: 'Top P', help: "Only among the most likely words, up to this probability", min: 0, max: 1, step: 0.05},
        {key: 'repetition_penalty', label: 'Repetition penalty', help: "Above 1, the model repeats itself less", min: 1, max: 2, step: 0.01},
        {key: 'max_tokens', label: 'Longest answer', help: "In tokens, also those of the thoughts", min: 64, max: 4096, step: 64},
        {key: 'context_size', label: 'Memory', min: 4096, max: 32768, step: 4096,
            help: `Tokens of the recipe, the chat and the answer together${contextSize === undefined || contextSize === Number(options?.context_size ?? 8192) ? '' : ` (${contextSize} for this model)`}; load the model again to change it`},
        {key: 'context_ingredients', label: 'Ingredients to read', help: "How many above this one; 0 for all", min: 0, max: index},
        {key: 'thinking', label: 'Think before answering', help: "Qwen 3 and 3.5: slower, and it can use all the tokens of the answer"},
    ]);
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <AssistantStatus state={ready ? 'on' : $kitchenState.isLoading ? 'waiting' : 'off'}>
        {#snippet text()}
            {ready ? 'Kitchen Online' : 'Kitchen Closed'}{#if $kitchenState.activeModel && !ready}: {$kitchenState.activeModel} is loaded{/if}
        {/snippet}
        <ModelInput value={options.model} models={availableModels} onchoose={selectModel} loaded={$kitchenState.activeModel}
                    disabled={$kitchenState.isBusy || $kitchenState.isLoading} placeholder="Select model..." />
        <Button color={ready ? 'secondary' : 'primary'} outline={ready || undefined} size="sm" onclick={load_model}
                disabled={problem?.instead !== undefined || $kitchenState.isLoading || $kitchenState.isBusy || !options.model}>
            {#if $kitchenState.isLoading}
                <span class="spinner-border spinner-border-sm"></span> Prep...
            {:else if ready}
                Reload
            {:else}
                Load Chef
            {/if}
        </Button>
        <Button size="sm" onclick={reset_service_worker} aria-label="Reset" title="Reset, if it is stuck: stop the service worker, and load the page again">
            <Icon name="arrow-repeat" aria-hidden="true" />
        </Button>
    </AssistantStatus>

    {#if problem}
        <div class="alert alert-warning assistant-alert" role="alert" data-testid="LocalAIAssistant-problem">
            <span>{problem.message}</span>
            {#if problem.instead}
                <Button color="primary" size="sm" onclick={() => selectModel(problem.instead)}>Use {problem.instead}</Button>
            {/if}
        </div>
    {/if}

    {#if $kitchenState.isLoading}
        <div class="assistant-progress">
            <Progress animated striped={$kitchenState.progress === 0} color="primary" label="Loading the model" value={$kitchenState.progress === 0 ? 100 : $kitchenState.progress} style="height: 0.375rem" />
            <div>{$kitchenState.progressText}</div>
        </div>
    {/if}

    <AIAssistantChat
        bind:messages
        isGenerating={isGeneratingLocally}
        bind:editingIndex
        bind:editingContent
        bind:chatContainer
        bind:isUserScrolling
        onEditMessage={editMessage}
        onDeleteMessage={deleteMessage}
        onCancelEdit={cancelEdit}
        onSaveEdit={saveEdit}
        bind:height={options.height}
        usualHeight={default_extra_options.height.default}
        onHeight={edit}
        bind:userInput
        placeholder="Ask your Sous-Chef..."
        disabled={!ready || ($kitchenState.isBusy && !isGeneratingLocally)}
        working={isSystemWorking}
        assistant={id}
        onAsk={question => { const draft = userInput; userInput = question; send_message(draft); }}
        onSend={() => send_message()}
        onStop={engine.interrupt}
        onClear={clear_messages}
    >
        {#snippet empty()}
            {#if ready}
                Ask about ASP Chef, or about the ingredients above this one. Nothing leaves this computer.
            {:else if $kitchenState.isLoading}
                The model is getting ready...
            {:else}
                Load the model to ask questions: the first time it is downloaded. It runs on this computer.
            {/if}
            {#if !can_suggest(options.model) && !$kitchenState.isLoading}
                <p class="mt-2 mb-0">Models of 4B or more can also suggest ingredients to add with a click.</p>
            {/if}
        {/snippet}
        {#snippet notice()}
            {#if $kitchenState.isBusy && !isGeneratingLocally}
                <div class="chat-working">
                    The model is answering another assistant, or another tab.
                    <Button color="danger" size="sm" onclick={force_stop_global}>Stop it</Button>
                </div>
            {:else if !ready && !$kitchenState.isLoading && messages.length > 0}
                <div class="chat-working">Load the model to go on.</div>
            {/if}
        {/snippet}
    </AIAssistantChat>

    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit}>
        <SystemPrompt bind:value={options.system_prompt} disabled={$kitchenState.isBusy} onedit={edit} />
    </Options>
</Operation>
