<script module>
    // the logic of the operation is in LocalAIAssistant.logic.ts
    import * as logic from "./LocalAIAssistant.logic";
    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {track} from "$lib/track";
    import {ui} from "$lib/state.svelte";
    import {Recipe} from "$lib/recipe";
    import {AIAssistantUtils} from "./ai_assistant";
    import {describe_operations, find_help, recipe_context} from "./assistant_context";
    import {LOCAL_SYSTEM_PROMPT, OLD_LOCAL_SYSTEM_PROMPT} from "./ai_assistant_options";
    import * as engine from "./local_engine";
    import {available_models as availableModels, kitchenState} from "./local_engine";
    import {explain} from "./local_model_errors";
    import {operations_list, request_messages, system_message, tool_call, clean_answer} from "./local_assistant_prompt";

    import { onMount, onDestroy, tick, untrack } from "svelte";
    import { Button, Icon, Input, Progress } from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";
    import AssistantStatus from "./+AssistantStatus.svelte";
    import SystemPrompt from "./+SystemPrompt.svelte";
    import { Utils } from "$lib/utils";
    import {paced} from "./chat_view";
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
    let interactionCount = $state.raw(0);
    let pendingClear = false;
    let chatContainer = $state();
    let isUserScrolling = $state.raw(false);
    let editingIndex = $state.raw(-1);
    let editingContent = $state.raw("");
    let isModelDropdownOpen = $state.raw(false);
    let highlightedModelIndex = $state.raw(-1);
    let modelInputElement = $state.raw();
    let modelDropdownElement = $state.raw();
    let modelSearch = $state.raw(options?.model ?? "");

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

    function openModelDropdown() {
        if ($kitchenState.isBusy || $kitchenState.isLoading) return;
        isModelDropdownOpen = true;
        highlightedModelIndex = filteredModels.findIndex((modelName) => modelName === options.model);
    }

    function closeModelDropdown() {
        isModelDropdownOpen = false;
        highlightedModelIndex = -1;
        modelSearch = options?.model ?? "";
    }

    function updateModelSearch(value) {
        modelSearch = value;
        isModelDropdownOpen = true;
        highlightedModelIndex = 0;
    }

    function selectModel(modelName) {
        modelSearch = modelName;
        options.model = modelName;
        closeModelDropdown();
        edit();

        tick().then(() => {
            if (modelInputElement && modelInputElement.focus) {
                modelInputElement.focus();
            }
        });
    }

    function handleModelInputKeydown(event) {
        if (!isModelDropdownOpen && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            openModelDropdown();
            event.preventDefault();
            return;
        }

        if (event.key === "Escape") {
            closeModelDropdown();
            event.preventDefault();
            return;
        }

        if (!isModelDropdownOpen || filteredModels.length === 0) return;

        if (event.key === "ArrowDown") {
            highlightedModelIndex = highlightedModelIndex < filteredModels.length - 1 ? highlightedModelIndex + 1 : 0;
            event.preventDefault();
            return;
        }

        if (event.key === "ArrowUp") {
            highlightedModelIndex = highlightedModelIndex > 0 ? highlightedModelIndex - 1 : filteredModels.length - 1;
            event.preventDefault();
            return;
        }

        if (event.key === "Enter" && highlightedModelIndex >= 0) {
            selectModel(filteredModels[highlightedModelIndex]);
            event.preventDefault();
        }
    }

    function handleModelBlur(event) {
        const nextTarget = event.relatedTarget;

        if (modelDropdownElement && nextTarget && modelDropdownElement.contains(nextTarget)) {
            return;
        }

        closeModelDropdown();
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
        return await request_messages({
            ...recipe_context(index, options.context_ingredients, arrived),
            system: system_message(prompt, operations_list(await operations_described())),
            history: messages.slice(0, -1),
            help,
            context_size: $kitchenState.contextSize ?? contextSize,
            max_tokens: options.max_tokens,
            scale,
        });
    }

    /** The answer to the messages, with less of the recipe if they do not fit (only the model can count its tokens). */
    async function start_stream() {
        const help = await find_help(messages.at(-2)?.content ?? '', await operations_described());
        for (let scale = 1; ; scale /= 2) {
            const {messages: request, shortened} = await prepare_request(scale, help);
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
                return {first: await chunks.next(), chunks, shortened};     // the prompt is read before the first word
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

    async function send_message() {
        if ($kitchenState.isBusy) return;     // also for another assistant, or in another tab
        const result = await cl.send_message();

        if (result) {
            ({ messages, userInput, interactionCount } = result);
            await generate_response();
        }
    }

    async function generate_response() {
        if (!$kitchenState.activeModel || isGeneratingLocally || $kitchenState.isBusy) return;

        isGeneratingLocally = true;
        engine.start_answer();
        pendingClear = false;
        let lost = false;
        const names = Recipe.operations('');
        let stop_showing;       // what is still to be shown, before the error under it

        try {
            for (let go_on = true; go_on;) {
                go_on = false;
                messages = [...messages, { role: "assistant", content: "", showThinking: false }];
                const {first, chunks, shortened} = await start_stream();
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
                for (let {value, done} = first; !done && !pendingClear; {value, done} = await chunks.next()) {
                    reason = value.choices[0]?.finish_reason ?? reason;
                    const text = value.choices[0]?.delta?.content;
                    if (text && messages.length > 0) {
                        answer += text;
                        shown.set(answer);
                    }
                }
                shown.flush();
                if (pendingClear) {
                    await chunks.return?.();
                    break;
                }

                const request = reason === 'abort' ? null : tool_call(answer, names);
                if (request) {
                    const result = await AIAssistantUtils.handleAssistantToolCall(request, interactionCount, ui.recipe_input, true);
                    if (pendingClear) break;
                    if (result && !result.stop) {
                        interactionCount = result.interactionCount;
                        isSystemWorking = true;
                        messages = [...messages, result.systemMessage];
                        go_on = true;
                    }
                    continue;
                }
                const notes = [
                    reason === 'length' && 'The answer is not complete: it reached “Max output”, or the end of the memory of the model.',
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
    let cl = $derived(AIAssistantUtils.common_logic(messages, userInput, isGeneratingLocally, interactionCount, generate_response));
    $effect.pre(() => {
        track(options, isModelDropdownOpen);  // dependencies of the legacy `$:` statement
        untrack(() => {
            if (options?.model !== modelSearch && !isModelDropdownOpen) {
                modelSearch = options?.model ?? "";
            }
        });
    });
    let normalizedModelSearch = $derived((modelSearch ?? "").toLowerCase().trim());
    let filteredModels = $derived(normalizedModelSearch
        ? availableModels.filter((modelName) =>
            modelName.toLowerCase().includes(normalizedModelSearch)
        )
        : availableModels);
    $effect.pre(() => {
        track(filteredModels);  // dependencies of the legacy `$:` statement
        untrack(() => {
            if (highlightedModelIndex >= filteredModels.length) {
                highlightedModelIndex = filteredModels.length - 1;
            }
        });
    });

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
        <Button size="sm" onclick={reset_service_worker} title="If it is stuck: stop the service worker, and load the page again">
            <Icon name="arrow-repeat" aria-hidden="true" /> Reset
        </Button>
    </AssistantStatus>

    <div class="assistant-model">
        <div class="model-autocomplete-wrapper">
            <Input
                type="text"
                bind:this={modelInputElement}
                value={modelSearch}
                oninput={(e) => updateModelSearch(e.currentTarget.value)}
                onfocus={openModelDropdown}
                onkeydown={handleModelInputKeydown}
                onblur={handleModelBlur}
                disabled={$kitchenState.isBusy || $kitchenState.isLoading}
                class="w-100"
                placeholder="Select model..."
                aria-label="Model"
                autocomplete="off"
                spellcheck="false"
            />

            {#if isModelDropdownOpen && !$kitchenState.isBusy && !$kitchenState.isLoading}
                <div bind:this={modelDropdownElement} class="model-autocomplete">
                    {#each filteredModels as modelName, modelIndex (modelIndex)}
                        <button
                            type="button"
                            class={['model-autocomplete-item', {
                                'active-model': modelName === options.model,
                                highlighted: modelIndex === highlightedModelIndex,
                            }]}
                            onmousedown={(event) => { event.preventDefault(); selectModel(modelName); }}
                        >
                            <span class="model-autocomplete-item-name">{modelName}</span>
                            {#if modelName === $kitchenState.activeModel}
                                <span class="model-autocomplete-loaded">loaded</span>
                            {/if}
                        </button>
                    {:else}
                        <div class="model-autocomplete-empty">No matching models</div>
                    {/each}
                </div>
            {/if}
        </div>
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
    </div>

    {#if problem}
        <div class="alert alert-warning" role="alert" data-testid="LocalAIAssistant-problem">
            {problem.message}
            {#if problem.instead}
                <Button color="primary" size="sm" class="mt-2 d-block" onclick={() => selectModel(problem.instead)}>Use {problem.instead}</Button>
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
        disabled={!ready || $kitchenState.isBusy}
        working={isSystemWorking}
        onSend={send_message}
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
