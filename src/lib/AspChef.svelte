<script>
    import Operations from "$lib/OperationsPanel.svelte";
    import {Alert, Col, Progress, Row} from "@sveltestrap/sveltestrap";
    import {Recipe} from "$lib/recipe";
    import InputPanel from "$lib/InputPanel.svelte";
    import OutputPanel from "$lib/OutputPanel.svelte";
    import {
        baking_delay,
        input_height,
        io_panel_width,
        operations_panel_width,
        pause_baking,
        processing_index,
        readonly_ingredients,
        recipe,
        recipe_input,
        show_help,
        show_ingredient_details,
        show_ingredient_headers,
        encode_input,
        decode_output
    } from "$lib/stores";
    import RecipePanel from "$lib/RecipePanel.svelte";
    import {onDestroy, onMount, untrack} from "svelte";
    import {Utils} from "$lib/utils";
    import AsyncLock from "async-lock";
    import {keydown} from "dumbo-svelte";
    import {v4 as uuidv4} from 'uuid';
    import {consts} from "$lib/consts";

    let output_value = $state.raw([]);  // models: replaced as a whole, no need to proxy every atom

    let process_timeout = $state(null);
    let processing = $state(false);

    async function update_url(recipe_input, encode_input, decode_output) {
        if (recipe_unsubscribe === null) {
            return;
        }
        await Utils.delay(consts.UPDATE_URL_DELAY)
        location.hash = Recipe.serialize(recipe_input, {
            encode_input,
            decode_output,
            show_help: $show_help,
            show_operations: show_operations,
            show_io_panel: show_io_panel,
            show_ingredient_details: $show_ingredient_details,
            readonly_ingredients: $readonly_ingredients,
            show_ingredient_headers: $show_ingredient_headers,
            pause_baking: $pause_baking,
        });
    }

    const lock = new AsyncLock();
    let delayed_process_counter = 0;
    async function delayed_process(recipe_input, encode_input, decode_output, pause_baking) {
        if (recipe_unsubscribe === null) {
            return;
        }

        let id;
        lock.acquire('process', async () => {
            delayed_process_counter++;
            id = delayed_process_counter;
        });
        if (process_timeout !== null) {
            clearTimeout(process_timeout);
        }
        if (pause_baking) {
            await Recipe.abort()
            $processing_index = Recipe.number_of_ingredients;
            if (process_timeout) {
                clearTimeout(process_timeout);
                process_timeout = null;
            }
            return;
        }
        for (let count_attempt = 0; processing; count_attempt++) {
            if (id !== delayed_process_counter) {
                return;
            }
            if (count_attempt % 30 === 0) {
                await Utils.snackbar('Waiting for previous process to terminate...', { position: 'is-bottom-right' });
            }
            await Recipe.abort();
            await Utils.delay(100);
        }
        process_timeout = setTimeout(async () => {
            if (id !== delayed_process_counter) {
                return;
            }
            processing = true;
            output_value = await Recipe.process(recipe_input, encode_input);
            process_timeout = null;
            processing = false;
        }, $baking_delay);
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
        $recipe_input; $encode_input;
        untrack(() => Recipe.invalidate_cached_output(0));
    });
    $effect.pre(() => {
        const args = [$recipe_input, $encode_input, $decode_output, $pause_baking];
        untrack(() => delayed_process(...args));
    });
    $effect.pre(() => {
        $show_help; show_operations; show_io_panel;
        $show_ingredient_details; $readonly_ingredients; $show_ingredient_headers; $pause_baking;
        const args = [$recipe_input, $encode_input, $decode_output];
        untrack(() => update_url(...args));
    });

    function reload_recipe() {
        if (location.hash.length > 1) {
            const data = Recipe.deserialize(location.hash.slice(1));
            if (data !== null) {
                $recipe_input = data.input;
                Recipe.set_encode_input(data.encode_input);
                Recipe.set_decode_output(data.decode_output);
                $show_help = data.show_help;
                show_operations = data.show_operations;
                show_io_panel = data.show_io_panel;
                $show_ingredient_details = data.show_ingredient_details;
                $readonly_ingredients = data.readonly_ingredients;
                $show_ingredient_headers = data.show_ingredient_headers;
                $pause_baking = data.pause_baking;
            }
        }
        rerun_recipe();
    }

    function rerun_recipe() {
        Recipe.invalidate_cached_output(0);
        delayed_process($recipe_input, $encode_input, $decode_output, $pause_baking);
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

    let loading_operation_components = $state({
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
                Utils.snackbar(e);
            }
        });
        loading_operation_components.files = [];

        reload_recipe();
        recipe_unsubscribe = recipe.subscribe(async () => {
            await update_url($recipe_input, $encode_input, $decode_output);
            await delayed_process($recipe_input, $encode_input, $decode_output, $pause_baking);
        });
    }

    // started here, not in {#await}: the loader reads and writes loading_operation_components, which would make
    // the {#await} block depend on it and restart the loading at each update
    const loading = load_operation_components();

</script>

{#await loading}
    <Alert color="info">
        <h5 class="alert-heading">ASP Chef is loading!</h5>
        <p>Please, wait! I'm loading around {loading_operation_components.total} operations... </p>
    </Alert>
    <Progress animated value={loading_operation_components.processed} max={loading_operation_components.total} class="mb-2" />
    {#each loading_operation_components.files as file}
        <code>Operation {file} ready!</code><br />
    {/each}
{:then _}
    <Row class="vw-100 vh-100 m-0" style="overflow: hidden;">
        {#if show_operations}
            <Col class="p-0 vh-100" style="min-width: {$operations_panel_width}%; max-width: {$operations_panel_width}%; overflow-x: hidden; overflow-y: scroll;">
                <Operations />
            </Col>
        {/if}
        <Col id="recipe_panel_column" class="p-0 vh-100" style="background-color: lightgray; overflow-x: hidden; overflow-y: scroll;">
            <RecipePanel
                    reload_recipe={reload_recipe}
                    rerun_recipe={rerun_recipe}
                    bind:show_operations
                    bind:show_io_panel
            />
        </Col>
        {#if show_io_panel}
            <Col class="p-0 vh-100" style="min-width: {$io_panel_width}%; max-width: {$io_panel_width}%; overflow: hidden;">
                <div bind:this={input_panel_div} style="height: {$input_height}vh; overflow-x: hidden; overflow-y: scroll;">
                    <InputPanel bind:value={$recipe_input} />
                </div>
                <div bind:this={progress_panel_div} data-testid="AspChef-baking-bar">
                    <span class="d-test">{processing ? "Baking..." : "Ready!"}</span>
                    <Progress class="mb-0" multi style="font-family: monospace; font-weight: bold;">
                        <Progress bar animated color={processing ? "danger" : "warning"} value={process_timeout !== null ? 100 : 0}>
                            <span style="color: white;">{processing ? "Baking..." : "Heating the oven..."}</span>
                        </Progress>
                        <Progress bar color="success" value={process_timeout !== null ? 0 : 100}>
                            <span style="color: white;">Ready!</span>
                        </Progress>
                    </Progress>
                </div>
                <div bind:this={output_panel_div} style="height: {100 - $input_height}vh; padding-bottom: 1em; overflow-x: hidden; overflow-y: scroll;">
                    <OutputPanel value={output_value} change_input={(value) => $recipe_input = value} />
                </div>
            </Col>
        {/if}
    </Row>
{/await}
