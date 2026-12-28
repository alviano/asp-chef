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
    import {Button} from "$lib/ui";
    import {show_added} from "$lib/selection.svelte";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";
    import AssistantStatus from "./+AssistantStatus.svelte";
    import SystemPrompt from "./+SystemPrompt.svelte";
    import ServerModelInput from "$lib/operations/@LLMs/+ServerModelInput.svelte";
    import UnlistedModel from "$lib/operations/@LLMs/+UnlistedModel.svelte";
    import {REMOTE_SYSTEM_PROMPT} from "./ai_assistant_options";
    import {has_read_input} from "./input_text";
    import {calls_text, tools_for} from "./tools";
    import AIAssistantChat from "./+AIAssistant.svelte";
    import {onDestroy, tick} from "svelte";
    import {recipe} from "$lib/stores";
    import {secrets_of} from "$lib/core/secrets";
    import {answer_requests, check_of, describe_operations, find_help, recipe_context, requests_text} from "./assistant_context";
    import {operations_list, request_messages, without_thoughts} from "./local_assistant_prompt";
    import {loop_watcher, paced} from "./chat_view";
    import {HOW_TO_TRY, HOW_TO_USE_TEMPLATES} from "./trial";
    import {HOW_TO_CHANGE, HOW_TO_SUGGEST} from "./suggested_ingredients";
    import {RemoteError, has_tools, host_of, needs_key, read_answer, send} from "./remote_llm";

    const REGISTER = '@LLMs/Register API Key';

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
    $effect(() => {
        const look = () => { looked++; };
        window.addEventListener(LLMs.API_KEYS_CHANGED, look);
        return () => window.removeEventListener(LLMs.API_KEYS_CHANGED, look);
    });
    const missing_key = $derived.by(() => {
        void looked;
        void $recipe;
        return needs_key(options) && !LLMs.has_api_key(options.server);
    });

    // the ingredient where the key can be written, if any (counted from 1, as in the headers)
    const registering = $derived($recipe.findIndex(ingredient => ingredient.operation === REGISTER && ingredient.options.server === options.server) + 1);

    async function add_register() {
        const added = await Recipe.add_operation(REGISTER, {...Recipe.operation_default_options(REGISTER), server: options.server}, index);
        await show_added(added);
    }

    let model_field;
    let other_models = $state.raw();     // those of the server, if the model in use is not there

    function choose_model(model) {
        options.model = model;
        edit();
    }

    let messages = $state([]);
    let userInput = $state.raw("");
    let isGenerating = $state.raw(false);
    let isSystemWorking = $state.raw(false);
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
        accepted_input = undefined;
        abortController?.abort();
        abortController = null;
        messages = [];
        cancelEdit();
        isGenerating = false;
        isSystemWorking = false;
    }

    onDestroy(() => abortController?.abort());

    /** `draft`: what the user was writing, if the question is another one. */
    async function send_message(draft = '') {
        const result = await cl.send_message();
        if (result) {
            messages = result.messages;
            userInput = draft;
            model_field.check();
            await generate_response();
        }
    }

    const MAX_STEPS = 8;        // then it has to answer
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

    let accepted_input;         // what the user has sent already: not asked again

    async function can_read_input(start, end) {
        const asked = JSON.stringify([options.server, start, end, ui.recipe_input]);
        if (accepted_input === asked || await can_send_data()
            || await Utils.ask(`The assistant asks for the lines ${start}-${end} of the input. Send them to ${host_of(options.server)}?`)) {
            accepted_input = asked;
            return true;
        }
        return false;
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
    async function start_answer(api_key, signal, server_options) {
        descriptions ??= await describe_operations();
        // the same for all the steps to the answer
        const question = messages.findLast(({role, content}) => role === 'user' && !content.startsWith('SYSTEM:'))?.content ?? '';
        const help = await find_help(question, descriptions, index, 8);
        const documented = new Set([...help.map(text => text.split('\n')[0]),
            ...messages.flatMap(({content}) => content.startsWith('SYSTEM:') ? [...content.matchAll(/^(?:SYSTEM: )?Documentation for "(.+?)":$/gm)].map(([, name]) => name) : [])]);
        const {how_many, seen, input, models, ...context} = recipe_context(index, options.context_ingredients, arrived);
        const send_data = await can_send_data();
        if (!await check_secrets(how_many, send_data, context.errors)) {
            throw new RemoteError('Nothing was sent.');
        }
        const with_templates = /template|dumbo/i.test(JSON.stringify([messages.filter(({role}) => role === 'user').map(({content}) => content.startsWith('SYSTEM:') ? '' : content),
            $recipe.slice(index - how_many, index)]));
        let last_length = Infinity;
        let refusal;
        for (let scale = 1; ; scale /= 2) {
            const with_tools = has_tools(server_options);
            // what was read for this question comes after it, if there are tools
            const chat = with_tools ? messages.slice(0, messages.findLastIndex(({role, content}) => role === 'user' && !content.startsWith('SYSTEM:'))) : messages;
            const {messages: request, shortened, text_limit} = await request_messages({
                ...context,
                ...(send_data ? {input, models} : input.trim() === '' ? {input, models: null}
                    : {models: null, has_hidden_input: true, has_read: has_read_input(input, chat.map(({content}) => content))}),
                system: `${options.system_prompt || REMOTE_SYSTEM_PROMPT}\n\n### AVAILABLE OPERATIONS\n\nThis is the operation list: it is available, do not request it. Use only the options that are listed, with their exact names.\n\n${operations_list(descriptions, operation => Recipe.operation_options(operation))}\n\n### REQUESTS\n\nAsk for the documentation of all the operations that you need in one request, up to 8; not for those whose documentation you have. Then answer.\n\n### PROGRAMS\n\n${HOW_TO_TRY}${with_templates ? `\n\n### TEMPLATES\n\n${HOW_TO_USE_TEMPLATES}` : ''}\n\n### NEW INGREDIENTS\n\n${HOW_TO_SUGGEST}\n\n${HOW_TO_CHANGE}`,
                history: messages.slice(0, -1),
                help,
                context_size: 100000,       // the servers do not tell it
                max_tokens: options.max_tokens,
                scale,
                calls_of: with_tools ? content => AIAssistantUtils.parseAssistantToolCalls(content) : undefined,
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
                return {response: await send(server_options, api_key, request, signal, tools_for(with_templates)), shortened, documented, seen: seen.with_limit(text_limit)};
            } catch (error) {
                if (error.no_tools) {
                    scale *= 2;     // the same, with the requests as text
                    continue;
                }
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
            const asked_before = new Set();
            let steps = 0;                  // the requests of the model, for this question
            let checked = false;            // what it suggests
            let looped = false;             // it repeated itself, once
            for (let go_on = true; go_on && !signal.aborted;) {
                go_on = false;
                messages = [...messages, { role: "assistant", content: "", showThinking: false }];
                const api_key = needs_key(options) || LLMs.has_api_key(options.server)
                    ? await LLMs.access_api_key(options.server, Utils.ask).catch(reason => { throw new RemoteError(String(reason)); })
                    : undefined;
                const {response, shortened, documented, seen} = await start_answer(api_key, signal, looped || checked ? {...options, thinking: false} : options);
                change({seen});
                isSystemWorking = false;

                let thoughts = "";
                let answer = "";
                let reason;
                let ended = false;
                const called = [];
                const shown = paced(content => {
                    change({content});
                    tick().then(() => {
                        if (chatContainer && !isUserScrolling) {
                            chatContainer.scrollTop = chatContainer.scrollHeight;
                        }
                    });
                });
                stop_showing = shown.flush;
                const watch = {thoughts: loop_watcher(200, options.max_tokens / 2 * 3.5), answer: loop_watcher()}      // half for the answer;
                let loop;
                for await (const piece of read_answer(response)) {
                    reason = piece.reason ?? reason;
                    ended ||= piece.ended === true;
                    called.push(...piece.calls ?? []);
                    thoughts += piece.thought ?? "";
                    answer += piece.text ?? "";
                    if (piece.text || piece.thought) {
                        shown.set((thoughts ? `<think>${thoughts}${answer.trim() ? "</think>" : ""}` : "") + answer);
                    }
                    loop = watch.answer(answer) ?? (answer ? undefined : watch.thoughts(thoughts, true));
                    if (loop !== undefined) break;      // the server stops too
                }
                shown.flush();
                if (signal.aborted) break;
                const asked = calls_text(called);
                if (asked !== '') {
                    answer = asked;
                    change({content: (thoughts ? `<think>${thoughts}</think>` : "") + answer});
                }
                const only_thoughts = reason && answer.trim() === "" && thoughts !== "";
                if (loop !== undefined || (only_thoughts && !looped)) {
                    if (looped) {
                        change({content: answer ? answer.slice(0, loop) : "", error: 'The model started to repeat itself, and it was stopped: try with other words.'});
                        break;
                    }
                    looped = true;      // once more, without the reasoning: it is there that models repeat themselves
                    messages = messages.slice(0, -1);
                    go_on = true;
                    continue;
                }

                const calls = AIAssistantUtils.parseAssistantToolCalls(answer);
                if (calls.length > 0 && !(steps >= MAX_STEPS && answer.includes('```recipe'))) {
                    steps++;
                    if (steps > MAX_STEPS + 1) {
                        change({error: 'The model keeps on asking for documentation, and does not answer: try with other words, or with fewer things at once.'});
                        break;
                    }
                    const content = steps > MAX_STEPS
                        ? 'SYSTEM: No more requests for this question: answer it now with what you have, and say what is missing.'
                        : await answer_requests(calls, shortened ? new Set() : documented, asked_before, can_read_input);
                    if (signal.aborted) break;
                    change({step: requests_text(calls), collapsed: true});
                    isSystemWorking = true;
                    messages = [...messages, {role: 'user', content, collapsed: true}];
                    go_on = true;
                    continue;
                }
                const check = !checked && !/length|max_tokens/.test(reason) ? await check_of(without_thoughts(answer), seen, documented) : undefined;
                if (signal.aborted) break;
                if (check) {
                    checked = true;
                    change({step: 'First draft', collapsed: true});
                    isSystemWorking = true;
                    messages = [...messages, {role: 'user', content: check, collapsed: true}];
                    go_on = true;
                    continue;
                }
                const notes = [
                    looped && options.thinking && 'The model was thinking without an end: it answered again, without thinking first.',
                    /length|max_tokens/.test(reason) && 'The answer is not complete: it reached “Longest answer”, which includes the reasoning.',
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
    let cl = $derived(AIAssistantUtils.common_logic(messages, userInput, isGenerating));

    const right_type = $derived(LLMs.type_of_server(options.server, options.server_type));

    const fields = $derived([
        {key: 'server', label: 'Server URL', wide: true, disabled: isGenerating, placeholder: 'https://api.groq.com/openai/v1',
            onset: () => { options.server_type = right_type; }},
        {key: 'server_type', label: 'Server type', help: "How the questions are written for it", choices: LLMs.SERVER_TYPES().map(type => [type, type])},
        {key: 'endpoint', label: 'Endpoint', help: "Added to the URL of the server", placeholder: 'chat/completions'},
        {key: 'temperature', label: 'Temperature', help: "From 0 (always the most likely words) to 100", min: 0, max: 100},
        {key: 'max_tokens', label: 'Longest answer', help: "In tokens, also those of the thoughts", min: 64, step: 64},
        {key: 'context_ingredients', label: 'Ingredients to send', help: "How many above this one; 0 for all", min: 0, max: index},
        {key: 'thinking', label: 'Think before answering', help: "Slower; otherwise as little as the server allows"},
        // turned on here by the user: the assistant does not ask again (see `can_send_data`)
        {key: 'send_data', label: 'Send also the data', help: "The input, and the models that arrive here; the recipe and the names of the predicates (as link/2) are always sent",
            onset: () => { data_to = {server: options.server, wanted: true}; }},
    ]);
</script>

<svelte:window onfocus={() => looked++} />

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <AssistantStatus state={missing_key ? 'off' : 'on'} testid="RemoteAIAssistant-status">
        {#snippet text()}{missing_key ? 'No API key for' : 'Questions go to'} {host_of(options.server)}{/snippet}
        <ServerModelInput bind:this={model_field} bind:unlisted={other_models} value={options.model} server={options.server} endpoint={options.endpoint} disabled={isGenerating} placeholder="Model"
                          onchoose={choose_model} />
    </AssistantStatus>
    {#if missing_key}
        <div class="alert alert-warning assistant-alert" role="alert">
            <span>{registering ? 'Write' : 'Add'} the key of {options.server} with <strong>@LLMs/Register API Key</strong>{registering ? `, in #${registering}` : ''}.</span>
            {#if !registering}
                <Button color="primary" size="sm" onclick={add_register}>Add it above</Button>
            {/if}
        </div>
    {/if}

    {#if other_models}
        <UnlistedModel model={options.model} server={options.server} models={other_models} onchoose={choose_model} ongo={() => model_field.go()} />
    {/if}
    {#if right_type !== options.server_type}
        <div class="alert alert-warning assistant-alert" role="alert" data-testid="RemoteAIAssistant-type">
            <span>{host_of(options.server)} is not a server of type {options.server_type}: it is used as {right_type}.</span>
            <Button size="sm" onclick={() => { options.server_type = right_type; edit(); }}>Set the type to {right_type}</Button>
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
        bind:height={options.height}
        usualHeight={default_extra_options.height.default}
        onHeight={edit}
        bind:userInput
        placeholder="Ask your Remote Sous-Chef..."
        working={isSystemWorking}
        assistant={id}
        onAsk={question => { const draft = userInput; userInput = question; send_message(draft); }}
        onSend={() => send_message()}
        onStop={() => abortController?.abort()}
        onClear={clear_messages}
    />

    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit}>
        <SystemPrompt bind:value={options.system_prompt} disabled={isGenerating} onedit={edit} />
    </Options>
</Operation>
