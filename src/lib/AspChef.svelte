<script>
    import {track} from "$lib/track";
    import Operations from "$lib/OperationsPanel.svelte";
    import {Alert, Col, Progress, Row} from "$lib/ui";
    import {Recipe} from "$lib/recipe";
    import InputPanel from "$lib/InputPanel.svelte";
    import OutputPanel from "$lib/OutputPanel.svelte";
    import {recipe} from "$lib/stores";
    import {settings, ui} from "$lib/state.svelte";
    import PausedNotice from "$lib/PausedNotice.svelte";
    import RecipePanel from "$lib/RecipePanel.svelte";
    import Tour from "$lib/Tour.svelte";
    import {look_for_updates} from "$lib/registered.svelte";
    import RegisteredUpdates from "$lib/RegisteredUpdates.svelte";
    import UpdatedNotice from "$lib/UpdatedNotice.svelte";
    import {replaceState} from "$app/navigation";
    import {page} from "$app/state";
    import {onDestroy, onMount, untrack} from "svelte";
    import {load_markdown} from "$lib/markdown.svelte";
    import {Utils} from "$lib/utils";
    import {keydown} from "dumbo-svelte";
    import {v4 as uuidv4} from 'uuid';
    import {consts} from "$lib/consts";

    let output_value = $state.raw([]);  // models: replaced as a whole, no need to proxy every atom

    let process_timeout = $state(null);
    let processing = $state(false);

    let update_url_counter = 0;
    async function update_url(recipe_input, encode_input, decode_output) {
        if (recipe_unsubscribe === null) {
            return;
        }
        const id = ++update_url_counter;
        await Utils.delay(consts.UPDATE_URL_DELAY);
        if (id !== update_url_counter) {
            return;     // the last change writes the link, with all of them
        }
        write_url(recipe_input, encode_input, decode_output);
    }

    function write_url(recipe_input, encode_input, decode_output) {
        location.hash = Recipe.serialize(recipe_input, {
            encode_input,
            decode_output,
            show_help: ui.show_help,
            show_operations: show_operations,
            show_io_panel: show_io_panel,
            show_ingredient_details: ui.show_ingredient_details,
            readonly_ingredients: ui.readonly_ingredients,
            show_ingredient_headers: ui.show_ingredient_headers,
            pause_baking: ui.pause_baking,
        });
    }

    /** For the new version of the app: the recipe is in the link, also with a change made just before. */
    async function reload_app() {
        await Utils.delay(consts.EDITOR_DELAY + 100);
        write_url(ui.recipe_input, ui.encode_input, ui.decode_output);
        location.reload();
    }

    let delayed_process_counter = 0;
    let first_run = true;   // of the recipe in the link: nobody is typing, no need to wait
    async function delayed_process(recipe_input, encode_input, decode_output, pause_baking) {
        if (recipe_unsubscribe === null) {
            return;
        }

        const id = ++delayed_process_counter;     // at once: the loop below compares it with the last one
        if (process_timeout !== null) {
            clearTimeout(process_timeout);
        }
        if (pause_baking) {
            await Recipe.abort()
            ui.processing_index = Recipe.number_of_ingredients;
            if (process_timeout) {
                clearTimeout(process_timeout);
                process_timeout = null;
            }
            Recipe.run_pending = false;
            return;
        }
        Recipe.run_pending = true;
        for (let count_attempt = 0; processing; count_attempt++) {
            if (id !== delayed_process_counter) {
                return;
            }
            if (count_attempt % 30 === 0) {
                await Utils.snackbar('Waiting for previous process to terminate...', { position: 'bottom-right' });
            }
            await Recipe.abort();
            await Utils.delay(100);
        }
        process_timeout = setTimeout(async () => {
            if (id !== delayed_process_counter) {
                return;
            }
            processing = true;
            first_run = false;
            try {
                // components are loaded lazily: their views must be mounted to receive data (e.g., Image Capture)
                await Recipe.load_components_of_recipe();
                if (id !== delayed_process_counter) {
                    return;  // something changed while loading: a new run is waiting for this one
                }
                const output = await Recipe.process(recipe_input, encode_input);
                if (id === delayed_process_counter) {
                    output_value = output;
                }   // otherwise it was stopped by a change: its output is partial, or the error of the stopped clingo
            } finally {
                process_timeout = null;
                processing = false;
                if (id === delayed_process_counter) {
                    Recipe.run_pending = false;
                }
            }
        }, first_run ? 0 : Recipe.is_quick() ? Math.min(settings.baking_delay, consts.QUICK_BAKING_DELAY) : settings.baking_delay);
    }

    let recipe_unsubscribe = null;
    let input_panel_div = $state();
    let output_panel_div = $state();
    let progress_panel_div = $state();
    let show_operations = $state(true);
    let show_io_panel = $state(true);

    const keydown_uuid = uuidv4();

    Utils.capture_log();

    // Side effects of the legacy `$:` statements: each effect depends only on the values it lists, and the called
    // functions run untracked (they read state that must not become a dependency). $effect.pre keeps the legacy
    // timing (before the DOM is updated).
    $effect.pre(() => {
        track(ui.recipe_input, ui.encode_input);
        untrack(() => Recipe.invalidate_cached_output(0));
    });
    $effect.pre(() => {
        const args = [ui.recipe_input, ui.encode_input, ui.decode_output, ui.pause_baking];
        untrack(() => delayed_process(...args));
    });
    $effect.pre(() => {
        track(ui.show_help, show_operations, show_io_panel);
        track(ui.show_ingredient_details, ui.readonly_ingredients, ui.show_ingredient_headers, ui.pause_baking);
        const args = [ui.recipe_input, ui.encode_input, ui.decode_output];
        untrack(() => update_url(...args));
    });

    function reload_recipe() {
        if (location.hash.length > 1) {
            let data = null;
            try {
                data = Recipe.deserialize(location.hash.slice(1));
            } catch (error) {
                // the current recipe is kept (an empty one, when the app starts)
                Utils.snackbar("Cannot open the recipe of this link: the link is broken or incomplete.", {
                    body: String(error),  // as text: the link comes from anyone
                    color: "error",
                    autohide: false,
                });
            }
            if (data !== null) {
                ui.recipe_input = data.input;
                Recipe.set_encode_input(data.encode_input);
                Recipe.set_decode_output(data.decode_output);
                ui.show_help = data.show_help;
                show_operations = data.show_operations;
                show_io_panel = data.show_io_panel;
                ui.show_ingredient_details = data.show_ingredient_details;
                ui.readonly_ingredients = data.readonly_ingredients;
                ui.show_ingredient_headers = data.show_ingredient_headers;
                ui.pause_baking = data.pause_baking;
            }
        }
        rerun_recipe();
    }

    // the tour shows every panel
    $effect.pre(() => {
        if (ui.tour) {
            show_operations = true;
            show_io_panel = true;
        }
    });

    function rerun_recipe() {
        Recipe.invalidate_cached_output(0);
        delayed_process(ui.recipe_input, ui.encode_input, ui.decode_output, ui.pause_baking);
    }

    onMount(() => {
        $keydown.push([keydown_uuid, (event) => {
            const recipe_panel = document.getElementById('recipe_panel_column');
            if (event.key === 'ArrowLeft') {
                show_operations = !show_operations;
                Utils.snackbar(show_operations ? "Operations panel shown..." : "Operations panel hidden...");
                return true;
            } else if (event.key === 'ArrowRight') {
                show_io_panel = !show_io_panel;
                Utils.snackbar(show_io_panel ? "I/O panel shown..." : "I/O panel hidden...");
                return true;
            } else if (event.key === 'PageDown') {
                recipe_panel.scrollTop += recipe_panel.offsetHeight * 0.9;
                return true;
            } else if (event.key === 'PageUp') {
                recipe_panel.scrollTop -= recipe_panel.offsetHeight * 0.9;
                return true;
            } else if (event.key === 'ArrowDown') {
                recipe_panel.scrollTop += recipe_panel.offsetHeight * 0.1;
                return true;
            } else if (event.key === 'ArrowUp') {
                recipe_panel.scrollTop -= recipe_panel.offsetHeight * 0.1;
                return true;
            } else if (event.key === 'Home') {
                recipe_panel.scrollTop = 0;
                return true;
            } else if (event.key === 'End') {
                recipe_panel.scrollTop = recipe_panel.scrollHeight;
                return true;
            }
        }]);
    });

    onDestroy(() => {
        recipe_unsubscribe();
        $keydown = $keydown.filter(key_value => key_value[0] !== keydown_uuid);
    });

    const loading_operation_components = $state({
        processed: 0,
        total: 0,
        files: [],
    });
    async function load_operation_components() {
        await Recipe.load_operation_components((p, t, f, s, e) => {
            loading_operation_components.processed = p;
            loading_operation_components.total = t;
            if (!s) {
                loading_operation_components.files.unshift(f);
            }
            if (e) {
                Utils.snackbar(e, {color: 'error'});
            }
        });
        loading_operation_components.files = [];

        reload_recipe();
        if (page.url.searchParams.has('tour')) {    // from the navigation bar: in a new tab, without a recipe
            replaceState(location.pathname + location.hash, {});     // not in the links to the recipe
            ui.tour = Recipe.number_of_ingredients === 0 && ui.recipe_input === '';
        }
        // Markdown is not needed to start: load it now, before the user hovers on help or adds a Markdown ingredient
        setTimeout(() => load_markdown(), 0);
        void look_for_updates();
        recipe_unsubscribe = recipe.subscribe(async () => {
            void update_url(ui.recipe_input, ui.encode_input, ui.decode_output);
            await null;     // the first call comes before `recipe_unsubscribe` is set
            await delayed_process(ui.recipe_input, ui.encode_input, ui.decode_output, ui.pause_baking);
        });
    }

    // started here, not in {#await}: the loader reads and writes loading_operation_components, which would make
    // the {#await} block depend on it and restart the loading at each update
    Utils.preload_clingo();     // together with the operations: the first run of the recipe waits for it
    const loading = load_operation_components();

</script>

{#await loading}
    <Alert color="info">
        <h5 class="alert-heading">ASP Chef is loading!</h5>
        <p>Please, wait! I'm loading around {loading_operation_components.total} operations... </p>
    </Alert>
    <Progress label="Loading" animated value={loading_operation_components.processed} max={loading_operation_components.total} class="mb-2" />
    {#each loading_operation_components.files as file, item_index (item_index)}
        <code>Operation {file} ready!</code><br />
    {/each}
{:then _}
    <Row class="vw-100 vh-100 m-0" style="overflow: hidden;">
        {#if show_operations}
            <Col class="p-0 vh-100" style="min-width: {settings.operations_panel_width}%; max-width: {settings.operations_panel_width}%; overflow-x: hidden; overflow-y: scroll;">
                <Operations />
            </Col>
        {/if}
        <Col id="recipe_panel_column" class="p-0 vh-100" style="background-color: lightgray; overflow-x: hidden; overflow-y: scroll;">
            <PausedNotice />
            <RecipePanel
                    reload_recipe={reload_recipe}
                    rerun_recipe={rerun_recipe}
                    bind:show_operations
                    bind:show_io_panel
            />
        </Col>
        {#if show_io_panel}
            <Col class="p-0 vh-100" style="min-width: {settings.io_panel_width}%; max-width: {settings.io_panel_width}%; overflow: hidden;">
                <div bind:this={input_panel_div} style="height: {settings.input_height}vh; overflow-x: hidden; overflow-y: scroll;">
                    <InputPanel bind:value={ui.recipe_input} />
                </div>
                <div bind:this={progress_panel_div} data-testid="AspChef-baking-bar">
                    <span class="d-test">{processing ? "Baking..." : "Ready!"}</span>
                    <Progress class="mb-0" multi style="font-family: monospace; font-weight: bold;">
                        <Progress label="Baking" bar animated color={processing ? "danger" : "warning"} value={process_timeout !== null ? 100 : 0}>
                            <span style="color: white;">{processing ? "Baking..." : "Heating the oven..."}</span>
                        </Progress>
                        <Progress label={ui.pause_baking ? "Paused" : "Ready"} bar color={ui.pause_baking ? "warning" : "success"} value={process_timeout !== null ? 0 : 100}>
                            <span style="color: white;">{ui.pause_baking ? "Paused" : "Ready!"}</span>
                        </Progress>
                    </Progress>
                </div>
                <div bind:this={output_panel_div} style="height: {100 - settings.input_height}vh; padding-bottom: 1em; overflow-x: hidden; overflow-y: scroll;">
                    <OutputPanel value={output_value} change_input={(value) => ui.recipe_input = value} />
                </div>
            </Col>
        {/if}
    </Row>
    {#if ui.tour && settings.privacy_policy}
        <Tour onclose={() => { ui.tour = false; settings.tour = 'done'; }} />
    {/if}
    {#if settings.privacy_policy}
        <UpdatedNotice reload={reload_app} />
        <RegisteredUpdates />
    {/if}
{/await}
