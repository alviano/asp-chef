<script>
    import {leave_for_other_version} from "$lib/other_version";
    import {track} from "$lib/track";
    import Operations from "$lib/OperationsPanel.svelte";
    import {Alert, Col, Progress, Row} from "$lib/ui";
    import {Recipe} from "$lib/recipe";
    import InputPanel from "$lib/InputPanel.svelte";
    import OutputPanel from "$lib/OutputPanel.svelte";
    import {recipe} from "$lib/stores";
    import {settings, ui} from "$lib/state.svelte";
    import InterceptorWire from "$lib/InterceptorWire.svelte";
    import {interceptor_index} from "$lib/insertion";
    import {after, follow_recipe, PANELS, place_of} from "$lib/places.svelte";
    import PlaceWire from "$lib/PlaceWire.svelte";
    import {is_page} from "$lib/view";
    import {columns, is_phone, is_tablet, phone} from "$lib/phone.svelte";
    import PhoneBar from "$lib/PhoneBar.svelte";
    import StopPill from "$lib/StopPill.svelte";
    import TopBar from "$lib/TopBar.svelte";
    import PausedNotice from "$lib/PausedNotice.svelte";
    import RecipePanel from "$lib/RecipePanel.svelte";
    import Tour from "$lib/Tour.svelte";
    import UndoNotice from "$lib/UndoNotice.svelte";
    import {edit_input} from "$lib/history.svelte";
    import SelectionKeys from "$lib/SelectionKeys.svelte";
    import {selected_index} from "$lib/selection.svelte";
    import ColumnGrip from "$lib/ColumnGrip.svelte";
    import {look_for_updates} from "$lib/registered.svelte";
    import RegisteredUpdates from "$lib/RegisteredUpdates.svelte";
    import UpdatedNotice from "$lib/UpdatedNotice.svelte";
    import {goto} from "$app/navigation";
    import {page} from "$app/state";
    import {onDestroy, onMount, untrack} from "svelte";
    import {load_markdown} from "$lib/markdown.svelte";
    import {Utils} from "$lib/utils";
    import {keydown} from "dumbo-svelte";
    import {v4 as uuidv4} from 'uuid';
    import {consts} from "$lib/consts";

    let baked = $state(false);  // at least once: before, the output is not known
    let output_value = $state.raw([]);  // models: replaced as a whole, no need to proxy every atom

    const stop_index = $derived($recipe.findIndex(ingredient => ingredient.options.stop));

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
            name: ui.recipe_name,
            encode_input,
            decode_output,
            show_help: ui.show_help,
            show_operations: show_operations,
            input_place: ui.input_place,
            output_place: ui.output_place,
            input_after: ui.input_after,
            output_after: ui.output_after,
            show_ingredient_details: ui.show_ingredient_details,
            readonly_ingredients: ui.readonly_ingredients,
            show_ingredient_headers: ui.show_ingredient_headers,
            pause_baking: ui.pause_baking,
            page_colors: ui.page_colors,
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
            if (count_attempt % 50 === 49) {      // after 5 seconds: usually it is quick, and the top bar says that it is baking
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
                    baked = true;
                    Recipe.run_pending = false;
                }
            }
        }, first_run ? 0 : Recipe.is_quick() ? Math.min(settings.baking_delay, consts.QUICK_BAKING_DELAY) : settings.baking_delay);
    }

    ui.opening = location.hash.length > 1;
    let recipe_unsubscribe = null;
    let show_operations = $state(true);
    const show_io_panel = $derived(ui.input_place === 'side' || ui.output_place === 'side');
    const page_view = $derived(is_page(ui));    // what readers see: no bars, no list of operations
    const on_phone = $derived(is_phone() && !page_view);    // one part at a time
    // the choice in the link is for a wide screen
    const operations_shown = $derived(is_tablet() ? columns.tablet_operations : show_operations);

    function set_operations_shown(value) {
        if (is_tablet()) {
            columns.tablet_operations = value;
        } else {
            show_operations = value;
        }
    }

    /** Moves what is at the side out of it or, if nothing is there, what is hidden back to it. */
    function toggle_io_panel() {
        /** @type {import('$lib/view').Place[]} */
        const [from, to] = show_io_panel ? ['side', 'hidden'] : ['hidden', 'side'];
        ui.input_place = ui.input_place === from ? to : ui.input_place;
        ui.output_place = ui.output_place === from ? to : ui.output_place;
    }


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
        track(ui.recipe_name, ui.show_help, show_operations, ui.input_place, ui.output_place, ui.input_after, ui.output_after, ui.page_colors);
        track(ui.show_ingredient_details, ui.readonly_ingredients, ui.show_ingredient_headers, ui.pause_baking);
        const args = [ui.recipe_input, ui.encode_input, ui.decode_output];
        untrack(() => update_url(...args));
    });

    function reload_recipe() {
        if (leave_for_other_version('/')) {     // a link pasted in the address bar, then R
            return;
        }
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
                ui.recipe_name = data.name;
                ui.recipe_input = data.input;
                Recipe.set_encode_input(data.encode_input);
                Recipe.set_decode_output(data.decode_output);
                ui.show_help = data.show_help;
                show_operations = data.show_operations;
                ui.input_place = data.input_place;
                ui.output_place = data.output_place;
                ui.input_after = data.input_after;
                ui.output_after = data.output_after;
                ui.show_ingredient_details = data.show_ingredient_details;
                ui.readonly_ingredients = data.readonly_ingredients;
                ui.show_ingredient_headers = data.show_ingredient_headers;
                ui.pause_baking = data.pause_baking;
                ui.page_colors = data.page_colors;
            }
        }
        ui.opening = false;
        rerun_recipe();
    }

    // the tour shows every panel
    $effect.pre(() => {
        if (ui.tour) {
            show_operations = true;
            ui.input_place = ui.output_place = 'side';
        }
    });

    // dragging a column leaves some room to the recipe
    const widest = (max, other) => Math.min(max, 80 - other);

    function rerun_recipe() {
        Recipe.invalidate_cached_output(0);
        delayed_process(ui.recipe_input, ui.encode_input, ui.decode_output, ui.pause_baking);
    }

    // else they go to the previous and to the next ingredient: SelectionKeys.svelte
    const arrows_scroll = (event) => event.shiftKey || selected_index() === -1;

    onMount(() => {
        $keydown.push([keydown_uuid, (event) => {
            const recipe_panel = document.getElementById('recipe_panel_column');
            if (event.key === 'ArrowLeft') {
                set_operations_shown(!operations_shown);
                Utils.snackbar(operations_shown ? "Operations panel shown..." : "Operations panel hidden...");
                return true;
            } else if (event.uKey === 'F' && is_tablet() && !operations_shown && !ui.readonly_ingredients) {
                ui.palette = {};    // the list has its own field
                return true;
            } else if (event.key === 'ArrowRight') {
                toggle_io_panel();
                Utils.snackbar(show_io_panel ? "I/O panel shown..." : "I/O panel hidden...");
                return true;
            } else if (event.key === 'PageDown') {
                recipe_panel.scrollTop += recipe_panel.offsetHeight * 0.9;
                return true;
            } else if (event.key === 'PageUp') {
                recipe_panel.scrollTop -= recipe_panel.offsetHeight * 0.9;
                return true;
            } else if (event.key === 'ArrowDown' && arrows_scroll(event)) {
                recipe_panel.scrollTop += recipe_panel.offsetHeight * 0.1;
                return true;
            } else if (event.key === 'ArrowUp' && arrows_scroll(event)) {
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
            void goto(location.pathname + location.hash, {shallow: true, replace: true});     // not in the links to the recipe
            ui.tour = Recipe.number_of_ingredients === 0 && ui.recipe_input === '';
        }
        // Markdown is not needed to start: load it now, before the user hovers on help or adds a Markdown ingredient
        setTimeout(() => load_markdown(), 0);
        void look_for_updates();
        recipe_unsubscribe = recipe.subscribe(async (the_recipe) => {
            follow_recipe(the_recipe);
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

{#snippet input_panel()}
    <InputPanel bind:value={ui.recipe_input} plain={page_view && ui.input_place === 'recipe'} />
{/snippet}
{#snippet output_panel()}
    <OutputPanel value={output_value} waiting={!baked && !ui.pause_baking} change_input={(value) => edit_input(() => { ui.recipe_input = value; })} plain={page_view && ui.output_place === 'recipe'} />
{/snippet}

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
    <div class={['app-page', page_view && 'app-page-view', on_phone && `app-phone app-phone-${phone.part}`]}>
    <TopBar activity={processing ? 'baking' : process_timeout !== null ? 'waiting' : 'ready'} {reload_recipe} {rerun_recipe}
            {page_view} {show_io_panel} {toggle_io_panel} bind:show_operations={() => operations_shown, set_operations_shown} />
    <Row class="app-columns m-0">
        {#if operations_shown && !page_view && !on_phone}
            <Col class="p-0 app-column operations-column" style="min-width: {columns.operations_width}%; max-width: {columns.operations_width}%; overflow: hidden;">
                <Operations />
            </Col>
            <ColumnGrip name="Operations" side="left" bind:width={columns.operations_width} usual={columns.usual_operations_width}
                        min={consts.OPERATIONS_PANEL_MIN_VALUE} max={widest(consts.OPERATIONS_PANEL_MAX_VALUE, show_io_panel ? columns.io_width : 0)} />
        {/if}
        <Col id="recipe_panel_column" class={['p-0 app-column', !ui.show_ingredient_headers && 'recipe-page']} style="overflow-x: hidden; overflow-y: scroll;">
            <PausedNotice {page_view} />
            <RecipePanel input={ui.input_place === 'recipe' ? input_panel : undefined} output={ui.output_place === 'recipe' ? output_panel : undefined} />
        </Col>
        {#if show_io_panel}
            {const both = $derived(ui.input_place === ui.output_place)}
            {#if !page_view && !on_phone}
                <ColumnGrip name="Input and output" side="right" bind:width={columns.io_width} usual={columns.usual_io_width}
                            min={consts.IO_PANEL_MIN_VALUE} max={widest(consts.IO_PANEL_MAX_VALUE, operations_shown ? columns.operations_width : 0)} />
            {/if}
            <Col class="p-0 app-column io-column" style="min-width: {columns.io_width}%; max-width: {columns.io_width}%; overflow: hidden;">
                {#if ui.input_place === 'side'}
                    <div class="input-place" style="height: {both ? settings.input_height : 100}%; overflow-x: hidden; overflow-y: scroll;">
                        {@render input_panel()}
                    </div>
                {/if}
                {#if ui.output_place === 'side'}
                    <div class={['output-place', both && 'output-place-below']} style="height: {both ? 100 - settings.input_height : 100}%; padding-bottom: 1em; overflow-x: hidden; overflow-y: scroll;">
                        {@render output_panel()}
                    </div>
                {/if}
            </Col>
        {/if}
    </Row>
    {#if on_phone}<PhoneBar />{/if}
    {#if !page_view && !on_phone}<SelectionKeys />{/if}
    </div>
    {#if operations_shown && !on_phone && ui.show_ingredient_headers && !ui.readonly_ingredients && interceptor_index($recipe) !== -1}
        <InterceptorWire index={interceptor_index($recipe)} />
    {/if}
    {#if !on_phone && ui.show_ingredient_headers && !ui.readonly_ingredients}
        {#each PANELS as panel (panel)}
            {#if place_of(panel) === 'side' && after(panel) !== undefined}<PlaceWire {panel} />{/if}
        {/each}
    {/if}
    {#if (!on_phone || phone.part === 'recipe') && ui.show_ingredient_headers && stop_index !== -1}
        <StopPill index={stop_index} />
    {/if}
    {#if ui.tour}
        <Tour onclose={() => { ui.tour = false; settings.tour = 'done'; }} />
    {/if}
    <!-- always: it has the keys to undo, that are not only for who has closed the privacy notice -->
    <UndoNotice />
    {#if settings.privacy_policy}
        <UpdatedNotice reload={reload_app} />
        <RegisteredUpdates />
    {/if}
{/await}
