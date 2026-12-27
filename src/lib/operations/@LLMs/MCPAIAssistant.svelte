<script module>
    // the logic of the operation is in MCPAIAssistant.logic.ts
    import * as logic from "./MCPAIAssistant.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script lang="ts">
    import {track} from "$lib/track";
    import {Recipe} from "$lib/recipe";
    import { Button, Input, InputGroup, InputGroupText, Collapse } from '$lib/ui';
    import Operation from '$lib/Operation.svelte';
    import { onDestroy, tick, untrack } from 'svelte';
    import { recipe as recipeStore } from '$lib/stores';
    import { ui } from '$lib/state.svelte';
    import { Utils } from '$lib/utils';
    import { secrets_of } from '$lib/core/secrets';
    import { similar_operations } from '$lib/operations/@preview/@LLMs/local_assistant_prompt';
    import { context_start, in_context, insertion_index, is_local_server, options_problem, removal_count } from './mcp_context';

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let eventSource: EventSource | null = null;
    let status: 'Disconnected' | 'Connecting...' | 'Connected' | 'Error' = $state.raw('Disconnected');
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let log: { ts: string; msg: string; ok: boolean }[] = $state.raw([]);
    let syncTimer: ReturnType<typeof setTimeout> | null = $state.raw(null);
    let consecutiveErrors = 0;
    let connected_url = '';      // the options can change while connected (e.g., another recipe is opened)
    let allowed_url = '';        // the last server, not on this computer, the user agreed to use
    let destroyed = false;
    let isTuningOpen = $state.raw(false);

    const syncChannel = new BroadcastChannel('asp-chef-mcp-exclusive-connection');

    syncChannel.onmessage = (event) => {
        if (event.data.action === 'connect' && event.data.id !== id) {
            if (status === 'Connected' || status === 'Connecting...') {
                addLog(`Connection closed: another instance became active`, false);
                disconnect();
            }
        }
    };

    // the ingredients before the context, when the connection starts: counted again after each command, the context would
    // take one of them for each ingredient that is removed
    let outside: Set<string> | undefined = $state.raw();
    const counted_start = () => !options || !options.context_ingredients ? 0 : Math.max(0, index - options.context_ingredients);
    let start_index = $derived(outside ? context_start($recipeStore.map(({id}) => id), index, outside) : counted_start());

    function set_context() {
        outside = new Set($recipeStore.slice(0, counted_start()).map(({id}) => id));
    }

    let num_ingredients = $derived(index - start_index);

    const RECONNECT_DELAY_MS = 3000;

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function base_url(): string {
        return (options?.server_url || 'http://localhost:8100').replace(/\/$/, '');
    }

    function addLog(msg: string, ok = true) {
        const ts = new Date().toLocaleTimeString();
        log = [{ ts, msg, ok }, ...log].slice(0, 50);
    }

    /** What is wrong in the context, for the model: the server gives it as the result of a command. */
    const errors = $derived([
        ...(ui.input_error ? [`Input: ${ui.input_error}`] : []),
        ...$recipeStore.slice(start_index, index).flatMap(({operation}, i) =>
            ui.errors_at_index[start_index + i] ? [`Ingredient at index ${i} (${operation}): ${ui.errors_at_index[start_index + i]}`] : []),
    ]);

    let accepted_secrets = '';      // the user sends them anyway
    let asking = false;

    /** Whether what looks like a key can go to the server, and from there to a language model. */
    async function check_secrets(recipe: {operation: string, options: unknown}[]) {
        const found = secrets_of([
            ['the input', ui.recipe_input],
            ...recipe.map(({operation, options}, i): [string, unknown] => [`#${start_index + i + 1}. ${operation}`, options]),
        ], Utils.saved_keys());
        const list = found.map(({what, where}) => `${what} in ${where}`).join(', ');
        if (list === '' || list === accepted_secrets) return true;
        asking = true;
        const accepted = await Utils.ask(`There seems to be ${list}. The MCP server, and the language model that uses it, would read it. Press OK to send it, or Cancel to disconnect.`);
        asking = false;
        if (accepted) {
            accepted_secrets = list;
            sync_soon();    // what changed meanwhile
        }
        return accepted;
    }

    async function post(path: string, body: object) {
        const response = await fetch(`${connected_url}/${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            throw new Error(`the server answered ${response.status}`);
        }
    }

    let results: { request_id: string, refused?: string }[] = [];      // of the commands, to tell the server

    /** Send the recipe, with its errors; `refused`: the commands that were not executed. */
    async function syncRecipe(refused: string[] = [], running = false) {
        if (status !== 'Connected' || asking) return;

        try {
            const recipe = JSON.parse(
                Recipe.ingredients_to_json_string(start_index, num_ingredients + 1)
            );
            if (!await check_secrets(recipe)) {
                addLog('disconnected: there is a key in the recipe', false);
                disconnect();
                return;
            }
            if (status !== 'Connected') return;

            const told = results;
            results = [];
            await post('sync', {
                recipe,
                input: ui.recipe_input,
                encode_input: ui.encode_input,
                context_start: start_index,
                results: told,
                running,
                connector_index: num_ingredients,
                connector_id: id,
                errors: [...refused, ...errors],
                global_options: {
                    pause_baking: ui.pause_baking,
                    readonly_ingredients: ui.readonly_ingredients,
                    show_ingredient_headers: ui.show_ingredient_headers,
                    show_ingredient_details: ui.show_ingredient_details,
                    show_help: ui.show_help
                }
            });
        } catch (err) {
            addLog(`sync failed: ${err}`, false);
        }
    }

    async function syncDocs() {
        if (status !== 'Connected') return;
        try {
            const docs = await Promise.all(Recipe.operations('').map(operation =>
                Recipe.operation_doc(operation, false, true, true).then(doc => [operation, doc], () => [operation, '(no documentation)'])));
            if (status !== 'Connected') return;
            await post('docs', { docs: Object.fromEntries(docs) });
        } catch (err) {
            addLog(`docs sync failed: ${err}`, false);
        }
    }

    function sync_soon() {
        if (syncTimer) clearTimeout(syncTimer);
        // the end of a command is told by the command: another message would be taken for its result
        syncTimer = setTimeout(() => { if (!executing) syncRecipe(); }, 300);
    }

    $effect.pre(() => {
        track(status, $recipeStore, ui.recipe_input, errors.join());  // dependencies of the legacy `$:` statement
        untrack(() => {
            if (status === 'Connected' && ($recipeStore || ui.recipe_input !== undefined)) {
                sync_soon();
            }
        });
    });

    type ActionHandler = (data: any) => Promise<void>;

    /** A command that is not executed: the model is told why. */
    function refuse(message: string): never {
        throw new Error(message);
    }

    function check_operation(operation: unknown) {
        const exists = (name: string) => Recipe.has_operation_type(name) || Recipe.has_operation_type(`@deprecated/${name}`);
        if (typeof operation !== 'string' || !exists(operation)) {
            const similar = similar_operations(String(operation), Recipe.operations(''));
            refuse(`there is no operation "${operation}"${similar.length > 0 ? `; similar ones: ${similar.join(', ')}` : ''}`);
        }
    }

    function check_options(operation: string, options: unknown, current = {}) {
        const problem = options_problem(operation, options, Recipe.operation_default_options(operation), current);
        if (problem) {
            refuse(problem);
        }
    }

    const ACTION_HANDLERS: Record<string, ActionHandler> = {
        get_recipe: async () => {
            addLog('get_recipe → synced');     // sent after each command
        },

        set_input: async (data) => {
            if (typeof (data.input ?? '') !== 'string') {
                refuse('set_input failed: the input must be a text');
            }
            ui.recipe_input = data.input ?? '';
            if (data.encode !== undefined) {
                ui.encode_input = !!data.encode;
            }
            addLog(`set_input (encode: ${!!data.encode})`);
        },

        set_global_option: async (data) => {
            const val = !!data.value;
            switch (data.option) {
                case 'pause_baking':
                    ui.pause_baking = val;
                    ui.errors_at_index.length = 0;
                    Recipe.invalidate_cached_output(0);
                    break;
                case 'readonly_ingredients':
                    ui.readonly_ingredients = val;
                    break;
                case 'show_ingredient_headers':
                    ui.show_ingredient_headers = val;
                    break;
                case 'show_ingredient_details':
                    ui.show_ingredient_details = val;
                    break;
                case 'show_help':
                    ui.show_help = val;
                    break;
                default:
                    refuse(`unknown global option "${data.option}"`);
            }
            addLog(`set_global_option ${data.option}=${val}`);
        },

        add_operation: async (data) => {
            check_operation(data.operation);
            check_options(data.operation, data.options);
            const position = insertion_index(data.at_index, num_ingredients);
            if (position === null) {
                refuse('add_operation failed: invalid at_index');
            }
            const at = start_index + position;
            const mergedOptions = {
                ...Recipe.operation_default_options(data.operation),
                ...(data.options || {})
            };
            await Recipe.add_operation(data.operation, mergedOptions, at);
            addLog(`add_operation "${data.operation}" at ${at}`);
        },

        remove_all_operations: async () => {
            if (num_ingredients > 0) {
                Recipe.remove_operations(start_index, num_ingredients);
            }
            addLog('remove_all_operations (in context)');
        },

        remove_operations: async (data) => {
            const at_index = data.at_index ?? 0;
            const count = removal_count(at_index, data.how_many, num_ingredients);
            if (count === null) {
                refuse('remove_operations failed: invalid at_index or how_many');
            }

            const start = start_index + at_index;
            Recipe.remove_operations(start, count);
            addLog(`remove_operations at ${start} (count: ${count})`);
        },

        edit_operation: async (data) => {
            const recipe = (Recipe as any).recipe as any[];
            const ingredient =
                recipe.find((ing) => ing.id === data.op_id) ||
                (in_context(data.at_index, num_ingredients)
                    ? recipe[start_index + data.at_index]
                    : null);

            if (!ingredient) {
                refuse('edit_operation failed: ingredient not found or out of context');
            }

            const target_index = recipe.indexOf(ingredient);
            if (!in_context(target_index - start_index, num_ingredients)) {
                refuse('edit_operation ignored: ingredient out of context');
            }

            check_options(ingredient.operation, data.options, ingredient.options);
            Recipe.edit_operation(ingredient.id, target_index, {
                ...ingredient.options,
                ...(data.options || {})
            });
            addLog(`edit_operation id=${ingredient.id}`);
        },

        fix_operation: async (data) => {
            const recipe = (Recipe as any).recipe as any[];
            const ingredient =
                recipe.find((ing) => ing.id === data.op_id) ||
                (in_context(data.at_index, num_ingredients)
                    ? recipe[start_index + data.at_index]
                    : null);

            if (!ingredient) {
                refuse('fix_operation failed: ingredient not found or out of context');
            }

            const target_index = recipe.indexOf(ingredient);
            if (!in_context(target_index - start_index, num_ingredients)) {
                refuse('fix_operation ignored: ingredient out of context');
            }

            check_operation(data.operation);
            Recipe.fix_operation(ingredient.id, target_index, data.operation);
            addLog(`fix_operation id=${ingredient.id} → "${data.operation}"`);
        },

        swap_operations: async (data) => {
            if (!in_context(data.index_1, num_ingredients) || !in_context(data.index_2, num_ingredients)) {
                refuse('swap_operations ignored: index out of context');
            }
            Recipe.swap_operations(start_index + data.index_1, start_index + data.index_2);
            addLog(`swap_operations ${data.index_1} ↔ ${data.index_2}`);
        },

        duplicate_operation: async (data) => {
            if (!in_context(data.at_index, num_ingredients)) {
                refuse('duplicate_operation failed: invalid at_index');
            }
            Recipe.duplicate_operation(start_index + data.at_index);
            addLog(`duplicate_operation at ${data.at_index}`);
        },

        toggle_apply_operation: async (data) => {
            if (!in_context(data.at_index, num_ingredients))
                refuse('toggle_apply_operation failed: invalid at_index');
            Recipe.toggle_apply_operation(start_index + data.at_index);
            addLog(`toggle_apply at ${data.at_index}`);
        },

        toggle_stop_at_operation: async (data) => {
            if (!in_context(data.at_index, num_ingredients))
                refuse('toggle_stop_at_operation failed: invalid at_index');
            Recipe.toggle_stop_at_operation(start_index + data.at_index);
            addLog(`toggle_stop at ${data.at_index}`);
        },

        toggle_show_operation: async (data) => {
            if (!in_context(data.at_index, num_ingredients))
                refuse('toggle_show_operation failed: invalid at_index');
            Recipe.toggle_show_operation(start_index + data.at_index);
            addLog(`toggle_show at ${data.at_index}`);
        },

        toggle_readonly_operation: async (data) => {
            if (!in_context(data.at_index, num_ingredients))
                refuse('toggle_readonly_operation failed: invalid at_index');
            Recipe.toggle_readonly_operation(start_index + data.at_index);
            addLog(`toggle_readonly at ${data.at_index}`);
        },

        toggle_hide_header_operation: async (data) => {
            if (!in_context(data.at_index, num_ingredients))
                refuse('toggle_hide_header_operation failed: invalid at_index');
            Recipe.toggle_hide_header_operation(start_index + data.at_index);
            addLog(`toggle_hide_header at ${data.at_index}`);
        }
    };

    let commands: any[] = [];
    let executing = false;
    const RESULT_MS = 2500;     // a server that does not say how long it waits (`wait_ms`) waits 3 seconds for a result
    const MAX_RESULT_MS = 60000;

    function dispatch(raw: string) {
        let data: any;
        try {
            data = JSON.parse(raw);
        } catch {
            return;
        }
        if (!data?.action) return;
        commands.push(data);
        if (!executing) execute();
    }

    /** Execute the commands that arrived, one after the other, and send the recipe with what went wrong. */
    async function execute() {
        executing = true;
        const refused: string[] = [];
        const start = performance.now();
        let wait: number | undefined;       // as the server says
        let running = false;
        try {
            for (;;) {
                while (commands.length > 0) {
                    const data = commands.shift();
                    let problem: string | undefined;
                    if (typeof data.wait_ms === 'number') {
                        wait = Math.min(Math.max(wait ?? 0, data.wait_ms), MAX_RESULT_MS);
                    }
                    try {
                        await (Object.hasOwn(ACTION_HANDLERS, data.action) ? ACTION_HANDLERS[data.action](data) : refuse(`unknown action "${data.action}"`));
                    } catch (err) {
                        const message = err instanceof Error ? err.message : String(err);
                        addLog(message.startsWith(data.action) ? message : `${data.action} failed: ${message}`, false);
                        refused.push(`${data.action} was not executed: ${message}`);
                        problem = message;
                    }
                    if (typeof data.request_id === 'string') {
                        results.push({ request_id: data.request_id, refused: problem });
                    }
                    await tick();       // the position of this ingredient, for the next command
                }
                await Utils.delay(50);
                if (destroyed || (commands.length === 0 && !Recipe.run_pending)) break;
                if (commands.length === 0 && performance.now() - start > (wait ?? RESULT_MS)) {
                    running = true;
                    if (refused.length === 0 && wait === undefined) {
                        await Utils.delay(700);     // it is not known if it works: the server says so
                    }
                    break;
                }
            }
        } finally {
            executing = false;
        }
        if (commands.length > 0) {
            execute();
        }
        await syncRecipe(refused, running);
    }

    async function connect() {
        if (eventSource) return;
        const server = base_url();
        // the URL comes with the recipe, maybe written by someone else, and the server reads and changes the recipe
        if (!is_local_server(server) && server !== allowed_url) {
            const allowed = await Utils.ask(`Connect to ${server}? It is not on this computer: it will read the recipe and its input, and can change them.`);
            if (!allowed) {
                disconnect();
                return;
            }
            allowed_url = server;
            // meanwhile, the ingredient can be removed, connected or changed
            if (destroyed || eventSource || base_url() !== server) return;
        }
        if (status === 'Disconnected') {     // not when it connects again by itself
            set_context();
        }
        connected_url = server;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }

        syncChannel.postMessage({ action: 'connect', id });

        const url = `${connected_url}/events`;
        addLog(`connecting to ${url}…`);
        status = 'Connecting...';
        Recipe.set_errors_at_index(index, undefined);
        eventSource = new EventSource(url);

        eventSource.onopen = async () => {
            status = 'Connected';
            consecutiveErrors = 0;
            addLog('SSE connected ✓');
            Recipe.set_errors_at_index(index, undefined);
            await syncRecipe();
            await syncDocs();
        };

        eventSource.addEventListener('command', (e: MessageEvent) => dispatch(e.data));
        eventSource.addEventListener('replaced', () => {
            addLog('Connection closed: another page connected to the server', false);
            disconnect();       // without connecting again: the two pages would take turns
        });
        eventSource.onmessage = (e: MessageEvent) => dispatch(e.data);

        eventSource.onerror = () => {
            addLog('SSE error — disconnected', false);
            // browsers ask the user before a site reaches a program on the same computer: a refusal is an error as any other
            const hint = status === 'Connecting...' && is_local_server(connected_url) ?
                '. Is the server running? If it is, let this site access the apps on this device, in the settings of the browser for this site' : '';
            status = 'Error';
            Recipe.set_errors_at_index(index, `SSE error — disconnected from ${url}${hint}`);
            eventSource?.close();
            eventSource = null;

            consecutiveErrors++;
            if (consecutiveErrors >= 5) {
                addLog('Connection disabled automatically after 5 consecutive failures', false);
                disconnect();
                return;
            }

            if (options?.auto_reconnect !== false) {
                addLog(`reconnecting in ${RECONNECT_DELAY_MS / 1000}s…`);
                reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
            }
        };
    }

    function disconnect() {
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        if (syncTimer) {
            clearTimeout(syncTimer);
            syncTimer = null;
        }
        eventSource?.close();
        eventSource = null;
        status = 'Disconnected';
        outside = undefined;
        commands = [];
        consecutiveErrors = 0;
        Recipe.set_errors_at_index(index, undefined);
    }

    onDestroy(() => {
        destroyed = true;
        disconnect();
        syncChannel.close();
    });
</script>

<style>
    .status-pill {
        font-size: 0.7rem;
        letter-spacing: 0.5px;
        text-transform: uppercase;
    }
</style>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#if options}
        <div data-theme="chef" class="paper p-3 border-0 rounded-3 bg-white shadow-sm overflow-hidden" style="border: 1px solid #e2e8f0 !important;">
            <div class="mb-3 p-2 bg-light border rounded-pill d-flex justify-content-between align-items-center px-3">
                <div class="d-flex align-items-center gap-2">
                    <div class="rounded-circle bg-{status === 'Connected' ? 'success' : status === 'Connecting...' ? 'warning' : status === 'Error' ? 'danger' : 'secondary'}"
                         style="width: 8px; height: 8px; box-shadow: 0 0 5px {status === 'Connected' ? '#198754' : status === 'Connecting...' ? '#ffc107' : status === 'Error' ? '#dc3545' : '#6c757d'}"></div>
                    <span class="small fw-bold text-muted status-pill">MCP Server: {status}</span>
                </div>
            </div>

            <div class="d-flex gap-2 mb-3">
                <InputGroup size="sm" class="shadow-sm rounded">
                    <InputGroupText class="bg-white border-end-0">🌐</InputGroupText>
                    <Input type="text" bind:value={options.server_url} oninput={edit} disabled={status === 'Connected' || status === 'Connecting...'} class="border-start-0 border-end-0" placeholder="http://localhost:8100" />
                    <Button color={status === 'Disconnected' ? 'success' : 'danger'} size="sm" onclick={() => status === 'Disconnected' ? connect() : disconnect()}>
                        {status === 'Disconnected' ? 'Connect' : 'Disconnect'}
                    </Button>
                    <Button color="outline-secondary" size="sm" class="rounded-end shadow-sm" onclick={() => (isTuningOpen = !isTuningOpen)}>⚙️ Settings</Button>
                </InputGroup>
            </div>

            <Collapse isOpen={isTuningOpen}>
                <div class="p-3 mb-3 border rounded-3 bg-white shadow-inner" style="border-style: dashed !important; border-color: #cbd5e0 !important;">
                    <div class="row g-3">
                        <div class="col-12">
                            <div class="form-check form-switch">
                                <input class="form-check-input" type="checkbox" role="switch" id="autoReconnectSwitch" bind:checked={options.auto_reconnect} onchange={edit} />
                                <label class="small fw-bold text-muted" for="autoReconnectSwitch">AUTO-RECONNECT</label>
                            </div>
                        </div>
                        <div class="col-12 mt-2">
                            <!-- svelte-ignore a11y_label_has_associated_control -->
                            <label class="small fw-bold text-muted d-flex justify-content-between mb-1">
                                <span>CONTEXT INGREDIENTS</span>
                                <span>{options.context_ingredients === 0 ? 'ALL' : options.context_ingredients}</span>
                            </label>
                            <input type="range" class="form-range" min="0" max={index} step="1" bind:value={options.context_ingredients} onchange={() => { edit(); set_context(); }} />
                        </div>
                    </div>
                </div>
            </Collapse>

            {#if log.length > 0}
                <details class="mt-1">
                    <summary class="small text-muted" style="cursor:pointer">Activity log ({log.length})</summary>
                    <div class="mt-1 p-1 border rounded bg-white" style="max-height:120px;overflow-y:auto;font-size:0.75rem;font-family:monospace;">
                        {#each log as entry, item_index (item_index)}
                            <div class={{'text-danger': !entry.ok}}>
                                <span class="text-muted">[{entry.ts}]</span>
                                {entry.msg}
                            </div>
                        {/each}
                    </div>
                </details>
            {/if}
        </div>
    {/if}
</Operation>