<script module>
    // the logic of the operation is in LocalAIAssistant.logic.ts
    import * as logic from "./LocalAIAssistant.logic";
    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {track} from "$lib/track";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Recipe} from "$lib/recipe";
    import {first_sentence} from "$lib/palette";
    import {AIAssistantUtils} from "./ai_assistant";
    import {LOCAL_SYSTEM_PROMPT, OLD_LOCAL_SYSTEM_PROMPT} from "./ai_assistant_options";
    import * as engine from "./local_engine";
    import {available_models as availableModels, kitchenState} from "./local_engine";
    import {explain} from "./local_model_errors";
    import {operations_list, relevant_operations, request_messages, shorten_texts, system_message, tool_call, clean_answer} from "./local_assistant_prompt";

    import { onMount, onDestroy, tick, untrack } from "svelte";
    import { Button, Input, InputGroup, InputGroupText, Progress, Collapse } from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import { Utils } from "$lib/utils";
    import AIAssistantChat from "./+AIAssistant.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let isTuningOpen = $state.raw(false);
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
        describe_operations().catch(() => { descriptions = undefined; });      // meanwhile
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

    // the operations, each with a sentence, for the model
    let descriptions;
    function describe_operations() {
        descriptions ??= Promise.all(Recipe.operations('').map(async name =>
            [name, await Recipe.operation_doc(name, true, true).then(first_sentence, () => '')]
        )).then(Object.fromEntries);
        return descriptions;
    }

    /** What can help the model with a question: a small one rarely asks for it. */
    async function find_help(question) {
        const found = await AIAssistantUtils.fetchDocumentation(relevant_operations(question, await describe_operations()), true);
        return found.flatMap(({name, documentation}) => documentation ? [`${name}\n${documentation}`] : []);
    }

    async function prepare_request(scale, help) {
        const prompt = !options.system_prompt || options.system_prompt === OLD_LOCAL_SYSTEM_PROMPT ? LOCAL_SYSTEM_PROMPT : options.system_prompt;
        const how_many = options.context_ingredients === 0 ? index : Math.min(options.context_ingredients, index);
        const reached = !(ui.stopped_at < index) && !$recipe.slice(0, index).some(ingredient => ingredient.options.apply && ingredient.options.stop);
        return await request_messages({
            system: system_message(prompt, operations_list(await describe_operations())),
            history: messages.slice(0, -1),
            recipe: async max_text => how_many === 0 ? '' : await Recipe.ingredients_to_yaml(index - how_many, how_many, value => shorten_texts(value, max_text)),
            input: ui.recipe_input,
            models: reached ? arrived?.map((model, i) => i < 3 ? model.map(atom => atom.str) : []) ?? null : undefined,     // the first 3 are sent
            errors: $recipe.flatMap(({operation}, i) => ui.errors_at_index[i] ? [`Ingredient #${i + 1} (${operation}): ${ui.errors_at_index[i]}`] : []),
            help,
            context_size: $kitchenState.contextSize ?? contextSize,
            max_tokens: options.max_tokens,
            scale,
        });
    }

    /** The answer to the messages, with less of the recipe if they do not fit (only the model can count its tokens). */
    async function start_stream() {
        const question = messages.at(-2)?.content ?? '';
        const help = question.startsWith('SYSTEM:') ? [] : await find_help(question);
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

        try {
            for (let go_on = true; go_on;) {
                go_on = false;
                messages = [...messages, { role: "assistant", content: "", showThinking: false }];
                const {first, chunks, shortened} = await start_stream();
                isSystemWorking = false;

                let answer = "";
                let reason;
                for (let {value, done} = first; !done && !pendingClear; {value, done} = await chunks.next()) {
                    reason = value.choices[0]?.finish_reason ?? reason;
                    const text = value.choices[0]?.delta?.content;
                    if (text && messages.length > 0) {
                        answer += text;
                        last_message({content: answer});
                        if (chatContainer && !isUserScrolling) {
                            chatContainer.scrollTop = chatContainer.scrollHeight;
                        }
                    }
                }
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

    .kitchen-closed-overlay {
        background: rgba(241, 245, 249, 0.8);
        backdrop-filter: blur(2px);
        border-radius: 12px;
        z-index: 20;
    }

    .model-autocomplete-wrapper {
        min-width: 0;
        overflow: visible;
    }

    .model-autocomplete {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        right: 0;
        max-height: 520px;
        overflow-y: scroll;
        overflow-x: hidden;
        z-index: 9999;
        border: 1px solid #dee2e6;
        overscroll-behavior: contain;
    }

    .model-autocomplete::-webkit-scrollbar {
        width: 8px;
    }

    .model-autocomplete::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 999px;
    }

    .model-autocomplete::-webkit-scrollbar-track {
        background: #f8fafc;
    }

    .model-autocomplete-item {
        width: 100%;
        border: 0;
        background: #ffffff;
        padding: 8px 12px;
        text-align: left;
        font-size: 0.8rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        cursor: pointer;
        color: #212529;
    }

    .model-autocomplete-item:hover,
    .model-autocomplete-item.highlighted {
        background: #f8f9fa;
    }

    .model-autocomplete-item.active-model {
        background: #eef6ff;
        font-weight: 600;
    }

    .model-autocomplete-item-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .model-autocomplete-empty {
        padding: 9px 12px;
        font-size: 0.8rem;
    }
</style>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div data-theme="chef" class="paper p-3 border-0 rounded-3 bg-white shadow-sm" style="border: 1px solid #e2e8f0 !important; overflow: visible;">
        <div class="mb-3 p-2 bg-light border rounded-pill d-flex justify-content-between align-items-center px-3">
            <div class="d-flex align-items-center gap-2">
                <div class="rounded-circle {($kitchenState.activeModel && $kitchenState.activeModel === options.model) ? 'bg-success' : 'bg-secondary'}" style="width: 8px; height: 8px; box-shadow: 0 0 5px {($kitchenState.activeModel && $kitchenState.activeModel === options.model) ? '#198754' : '#6c757d'}"></div>
                <span class="small fw-bold text-muted status-pill">
                    {($kitchenState.activeModel && $kitchenState.activeModel === options.model) ? "Kitchen Online" : "Kitchen Closed"}
                </span>
            </div>

            {#if $kitchenState.activeModel}
                <span class="badge rounded-pill bg-white text-dark border shadow-sm px-3" style="font-size: 0.75rem;">
                    {$kitchenState.activeModel}
                </span>
            {/if}
        </div>

        <div class="d-flex gap-2 mb-3">
            <InputGroup size="sm" class="shadow-sm rounded">
                <InputGroupText class="bg-white border-end-0">🤖</InputGroupText>

                <div class="position-relative flex-grow-1 model-autocomplete-wrapper">
                    <Input
                        type="text"
                        bind:this={modelInputElement}
                        value={modelSearch}
                        oninput={(e) => updateModelSearch(e.currentTarget.value)}
                        onfocus={openModelDropdown}
                        onkeydown={handleModelInputKeydown}
                        onblur={handleModelBlur}
                        disabled={$kitchenState.isBusy || $kitchenState.isLoading}
                        class="border-start-0 border-end-0 rounded-0"
                        placeholder="Select model..."
                        autocomplete="off"
                        spellcheck="false"
                    />

                    {#if isModelDropdownOpen && !$kitchenState.isBusy && !$kitchenState.isLoading}
                        <div
                            bind:this={modelDropdownElement}
                            class="model-autocomplete shadow-sm bg-white rounded-3"
                        >
                            {#if filteredModels.length > 0}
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
                                            <span class="badge bg-success rounded-pill ms-2">loaded</span>
                                        {/if}
                                    </button>
                                {/each}
                            {:else}
                                <div class="model-autocomplete-empty text-muted">
                                    No matching models
                                </div>
                            {/if}
                        </div>
                    {/if}
                </div>

                <Button color={$kitchenState.activeModel === options.model ? "warning" : "primary"} onclick={load_model} disabled={problem?.instead !== undefined || $kitchenState.isLoading || $kitchenState.isBusy || !options.model} class="px-3 fw-bold">
                    {#if $kitchenState.isLoading}
                        <span class="spinner-border spinner-border-sm me-1"></span> Prep...
                    {:else if !$kitchenState.activeModel}
                        Load
                    {:else if $kitchenState.activeModel === options.model}
                        Reload
                    {:else}
                        Swap Chef
                    {/if}
                </Button>
            </InputGroup>

            <Button color="outline-secondary" size="sm" class="rounded shadow-sm" onclick={() => isTuningOpen = !isTuningOpen}>⚙️</Button>
            <Button color="outline-danger" size="sm" class="rounded shadow-sm" onclick={reset_service_worker} title="Reset Service Worker">🔄</Button>
        </div>

        {#if problem}
            <div class="alert alert-warning small mb-3" role="alert" data-testid="LocalAIAssistant-problem">
                {problem.message}
                {#if problem.instead}
                    <Button color="primary" size="sm" class="mt-2 d-block" onclick={() => selectModel(problem.instead)}>Use {problem.instead}</Button>
                {/if}
            </div>
        {/if}

        <Collapse isOpen={isTuningOpen}>
            <div class="p-3 mb-3 border rounded-3 bg-white shadow-inner" style="border-style: dashed !important; border-color: #cbd5e0 !important;">
                <div class="row g-3">
                    <div class="col-6">
                        <label for="{id}-temperature" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>HEAT (TEMP)</span>
                            <span>{options.temperature}</span>
                        </label>
                        <input id="{id}-temperature" type="range" class="form-range" min="0" max="2" step="0.1" bind:value={options.temperature} onchange={edit} />
                    </div>

                    <div class="col-6">
                        <label for="{id}-top_p" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>PRECISION (TOP P)</span>
                            <span>{options.top_p}</span>
                        </label>
                        <input id="{id}-top_p" type="range" class="form-range" min="0" max="1" step="0.05" bind:value={options.top_p} onchange={edit} />
                    </div>

                    <div class="col-6 mt-2">
                        <label for="{id}-max_tokens" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>MAX OUTPUT</span>
                            <span>{options.max_tokens}</span>
                        </label>
                        <input id="{id}-max_tokens" type="range" class="form-range" min="64" max="4096" step="64" bind:value={options.max_tokens} onchange={edit} />
                    </div>

                    <div class="col-6 mt-2">
                        <label for="{id}-repetition_penalty" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>REPETITION</span>
                            <span>{options.repetition_penalty}</span>
                        </label>
                        <input id="{id}-repetition_penalty" type="range" class="form-range" min="1.0" max="2.0" step="0.01" bind:value={options.repetition_penalty} onchange={edit} />
                    </div>

                    <div class="col-12 mt-2">
                        <label for="{id}-context_ingredients" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>CONTEXT INGREDIENTS (steps above this one - 0 for all)</span>
                            <span>{options.context_ingredients}</span>
                        </label>
                        <input id="{id}-context_ingredients" type="range" class="form-range" min="0" max={index} step="1" bind:value={options.context_ingredients} onchange={edit} />
                    </div>

                    <div class="col-6 mt-2">
                        <label for="{id}-context_size" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>CONTEXT SIZE (load the model again)</span>
                            <span>{options.context_size ?? 8192}</span>
                        </label>
                        <input id="{id}-context_size" type="range" class="form-range" min="4096" max="32768" step="4096" value={options.context_size ?? 8192} onchange={(event) => { options.context_size = Number(event.currentTarget.value); edit(); }} />
                    </div>

                    <div class="col-6 mt-2">
                        <label class="small fw-bold text-muted d-flex align-items-center gap-2 mb-1">
                            <input type="checkbox" class="form-check-input" checked={options.thinking === true} onchange={(event) => { options.thinking = event.currentTarget.checked; edit(); }} />
                            <span>THINK BEFORE ANSWERING (Qwen 3 and 3.5)</span>
                        </label>
                    </div>

                    <div class="col-12 mt-2">
                        <label for="{id}-height" class="small fw-bold text-muted d-flex justify-content-between mb-1">
                            <span>HEIGHT (PX)</span>
                            <span>{options.height}</span>
                        </label>
                        <input id="{id}-height" type="range" class="form-range" min="200" max="1000" step="50" bind:value={options.height} onchange={edit} />
                    </div>

                    <div class="col-12 mt-2">
                        <InputGroup size="sm" class="mb-3 shadow-sm rounded overflow-hidden">
                            <InputGroupText class="bg-dark text-white border-0"><small class="fw-bold px-1">SYSTEM</small></InputGroupText>
                            <Input type="textarea" bind:value={options.system_prompt} oninput={edit} rows={10} disabled={$kitchenState.isBusy} class="border-0 bg-light" style="resize: none;" />
                        </InputGroup>
                    </div>
                </div>
            </div>
        </Collapse>

        {#if $kitchenState.isLoading}
            <div class="mb-3 px-1">
                <Progress animated striped={$kitchenState.progress === 0} color="primary" value={$kitchenState.progress === 0 ? 100 : $kitchenState.progress} style="height: 8px;" class="rounded-pill shadow-sm" />
                <div class="text-center mt-2 monospace text-primary" style="font-size: 0.7rem;">{$kitchenState.progressText}</div>
            </div>
        {/if}

        <div class="position-relative">
            {#if isSystemWorking}
                <div class="position-absolute top-0 start-50 translate-middle-x mt-2 z-index-20">
                    <div class="badge rounded-pill bg-info text-white shadow-sm p-2 px-3 d-flex align-items-center gap-2 animate-pulse" style="z-index: 100;">
                        <div class="spinner-border spinner-border-sm" role="status"></div>
                        <span class="small fw-bold">SYSTEM IS FETCHING DOCUMENTATION...</span>
                    </div>
                </div>
            {/if}

            {#if !$kitchenState.activeModel || $kitchenState.activeModel !== options.model || $kitchenState.isLoading}
                <div class="kitchen-closed-overlay position-absolute w-100 h-100 d-flex flex-column align-items-center justify-content-center text-center p-4">
                    <span style="font-size: 3rem;" class="mb-2">⏳</span>
                    <h6 class="fw-bold text-muted">Kitchen Station Blocked</h6>
                    <p class="small text-muted px-4">
                        {#if $kitchenState.isLoading}
                            Prepping the environment...
                        {:else}
                            Please load <strong>{options.model}</strong> to start the session.
                        {/if}
                    </p>

                    {#if !$kitchenState.isLoading && problem?.instead === undefined}
                        <Button color="primary" size="sm" class="rounded-pill px-4 shadow-sm" onclick={load_model}>Load Chef</Button>
                    {/if}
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
                height={options.height}
            />

            <div class="input-row align-items-stretch">
                <div class="bg-white border rounded-3 p-1 shadow-sm d-flex align-items-center">
                    <Input
                        type="textarea"
                        bind:value={userInput}
                        placeholder="Ask your Sous-Chef..."
                        class="border-0 shadow-none bg-transparent"
                        style="max-height: 150px; min-height: 50px; resize: none; width: 100%;"
                        disabled={isGeneratingLocally || $kitchenState.isLoading || $kitchenState.activeModel !== options.model}
                        onkeydown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                send_message();
                            }
                        }}
                    />
                </div>

                <div class="d-flex flex-column gap-1 justify-content-between">
                    {#if isGeneratingLocally}
                        <Button color="danger" class="rounded-3 shadow-sm fw-bold w-100" style="height: 50px;" onclick={engine.interrupt}>STOP</Button>
                    {:else}
                        <Button color="success" class="rounded-3 shadow-sm fw-bold w-100" style="height: 50px;" onclick={send_message} disabled={!userInput.trim() || $kitchenState.isBusy || $kitchenState.isLoading || $kitchenState.activeModel !== options.model}>
                            {$kitchenState.isBusy ? "..." : "SEND"}
                        </Button>
                    {/if}

                    <div class="d-flex flex-column align-items-center mt-1">
                        {#if $kitchenState.isBusy && !isGeneratingLocally}
                            <Button color="link" size="sm" class="text-danger text-decoration-none fw-bold p-0 mb-1" style="font-size: 0.6rem;" onclick={force_stop_global}>KILL</Button>
                        {/if}

                        <Button color="link" size="sm" class="text-muted text-decoration-none fw-bold p-0" style="font-size: 0.7rem;" onclick={clear_messages}>CLEAR</Button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</Operation>