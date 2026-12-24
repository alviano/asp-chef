<script>
    import {Recipe} from "$lib/recipe";
    import {consts} from "$lib/consts";
    import {link_in_new_version} from "$lib/core/new_version";
    import TryNewVersion from "$lib/TryNewVersion.svelte";
    import {flip} from "svelte/animate";
    import {dndzone} from "svelte-dnd-action";
    import {fromAction} from "svelte/attachments";
    import {recipe} from "$lib/stores";
    import {reactive_options, settings, ui} from "$lib/state.svelte";
    import {Badge, Button, ButtonGroup, Card, CardBody, CardHeader, CardTitle, Icon, Input, InputGroup} from "$lib/ui";
    import {keydown} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import Nop from "$lib/operations/Nop.svelte";
    import LazyOperation from "$lib/LazyOperation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {v4 as uuidv4} from "uuid";
    import OptionsModal from "$lib/OptionsModal.svelte";
    import Welcome from "$lib/Welcome.svelte";
    import SafelyLoadRecipeModal from "$lib/SafelyLoadRecipeModal.svelte";
    import Javascript from "$lib/operations/Javascript.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";
    import HiddenHeadersModal from "$lib/HiddenHeadersModal.svelte";


    let {
        show_operations = $bindable(),
        show_io_panel = $bindable(),
        reload_recipe = () => {},
        rerun_recipe = () => {}
    } = $props();

    let set_options = $state(false);
    let safely_open_recipe = $state(false);
    let hidden_headers = $state(false);

    function _reload_recipe() {
        Utils.forget_downloads();   // the user may have changed a file on GitHub
        reload_recipe();
        Utils.snackbar("Recipe reloaded!", { position: "top-left", color: "success" });
    }

    const first_visit = !settings.tour;

    function open_in_new_version() {
        window.open(link_in_new_version(consts.NEW_VERSION, new URL(Recipe.as_url()).hash.slice(1)), '_blank', 'noopener');
    }

    async function copy_to_clipboard() {
        const url = Recipe.as_url();
        await navigator.clipboard.writeText(url);
        Utils.snackbar("URL ready to be pasted!", { position: "top-left", color: "success" });
    }

    async function copy_short_url() {
        Utils.confirm({
            message: `The recipe contains no sensitive information and I want to create a short URL (path ${settings.github_path}) for it.`,
            onconfirm: async () => {
                try {
                    const url = await Recipe.shorten_link(Recipe.as_url().replace("http://localhost:5188", "https://asp-chef.alviano.net"));
                    await navigator.clipboard.writeText(url);
                    Utils.snackbar("Short URL ready to be pasted!", { position: "top-left", color: "success" });
                } catch (error) {
                    Utils.snackbar(error, { position: "top-left", color: "error" });
                }
            },
        });
    }

    function toggle_show_help() {
        ui.show_help = !ui.show_help;
    }

    function toggle_readonly_ingredients() {
        ui.readonly_ingredients = !ui.readonly_ingredients;
        rerun_recipe();
    }

    function toggle_show_ingredient_headers() {
        ui.show_ingredient_headers = !ui.show_ingredient_headers;
    }

    function toggle_show_details() {
        ui.show_ingredient_details = !ui.show_ingredient_details;
        rerun_recipe();
    }

    function toggle_pause_baking() {
        ui.pause_baking = !ui.pause_baking;
        ui.errors_at_index.length = 0;
        Recipe.invalidate_cached_output(0);
        Utils.snackbar("Baking " + (ui.pause_baking ? "disabled" : "enabled"), { position: "top-left" });
    }

    function remove_all() {
        Utils.confirm({
            message: "Remove all ingredients from the recipe?",
            onconfirm: () => {
                Recipe.remove_all_operations();
            }
        });
    }

    function fix_ingredient(index, id) {
        const operation = /** @type {HTMLInputElement} */ (document.querySelector(`div[data-fix-ingredient-index='${index}'] input`)).value;
        Recipe.fix_operation(id, index, operation);
    }

    // Not $state: a deep proxy would give operations proxies of their options, so that edits would not reach the
    // recipe store and options could not be sent to web workers.
    let items = $state.raw([]);
    let dragDisabled = $derived(ui.drag_disabled);
    
    const flipDurationMs = 300;
    async function handleDndConsider(e) {
        items = e.detail.items;
    }
    async function handleDndFinalize(e) {
        for (let index = 0; index < $recipe.length; index++) {
            // also from the dragged one, if it is again in its place: its component is a new one, with nothing to show
            const id = e.detail.items[index]?.id;
            if ($recipe[index]?.id !== id || id === e.detail.info.id) {
                Recipe.invalidate_cached_output(index);
                break;
            }
        }
        recipe.set(e.detail.items);
    }

    let unsubscribe = null;
    const keydown_uuid = uuidv4();

    onMount(async () => {
        unsubscribe = recipe.subscribe((value) => {
            // shallow copies: the store is often updated in place (same array, same ingredients), which runes
            // would not see as a change; copies make the {#each} below re-read every ingredient
            items = value.map(ingredient => ({...ingredient}));
        });

        $keydown.push([keydown_uuid, (event) => {
            if (event.uKey === 'D') {
                toggle_show_details();
                return true;
            } else if (event.uKey === 'C') {
                copy_to_clipboard();
                return true;
            } else if (event.uKey === 'P') {
                toggle_pause_baking();
                return true;
            } else if (event.uKey === 'H') {
                toggle_show_help();
                return true;
            } else if (event.uKey === 'E') {
                toggle_readonly_ingredients();
                return true;
            } else if (event.uKey === 'B') {
                toggle_show_ingredient_headers();
                return true;
            } else if (event.uKey === 'O') {
                set_options = true;
                return true;
            } else if (event.uKey === 'S') {
                safely_open_recipe = true;
                return true;
            } else if (event.uKey === 'R') {
                _reload_recipe();
                return true;
            }
        }]);

    });

    onDestroy(() => {
        unsubscribe();
        $keydown = $keydown.filter(key_value => key_value[0] !== keydown_uuid);
    });
</script>

<Card class="p-0">
    <CardHeader data-testid="RecipePanel-header">
        <CardTitle class="h4">
            Recipe
            <span class="float-end">
                <ButtonGroup>
                    <Popover title="Remove operation" value="Remove all ingredients from the recipe.">
                        <Button size="sm" color="danger" onclick={remove_all}><Icon name="trash" /></Button>
                    </Popover>
                </ButtonGroup>
                <ButtonGroup>
                    <Popover title="Show help">
                        {#snippet value()}
                            <div>
                                <p>Enable/disable inline help (pop-ups on top of operations and main controls).</p>
                                <p>Keybinding: <code>H</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                outline={!ui.show_help}
                                onclick={() => toggle_show_help()}>
                            <Icon name="question-square" />
                        </Button>
                    </Popover>
                    <Popover title="Options">
                        {#snippet value()}
                            <div>
                                <p>Set options of ASP Chef (saved in the local storage of your browser).</p>
                                <p>Keybinding: <code>O</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                onclick={() => set_options = true}>
                            <Icon name="gear" />
                        </Button>
                    </Popover>
                    <Popover title="Remote clingo">
                        {#snippet value()}
                            <div>
                                <p>Replace clingo-wasm with native clingo served by a remote server.</p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                color={settings.clingo_remote_on ? "warning" : "secondary"}
                                outline={!settings.clingo_remote_on}
                                onclick={() => settings.clingo_remote_on = !settings.clingo_remote_on}>
                            <Icon name="cloud-check" />
                        </Button>
                    </Popover>
                </ButtonGroup>
                <ButtonGroup>
                    <Popover title="Hide/show Operations panel">
                        {#snippet value()}
                            <div>
                                <p>Keybinding: <code>Arrow Left</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                outline={!show_operations}
                                onclick={() => show_operations = !show_operations}>
                            <Icon name="box-arrow-left" />
                        </Button>
                    </Popover>
                    <Popover title="Hide/show I/O panel">
                        {#snippet value()}
                            <div>
                                <p>Keybinding: <code>Arrow Right</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                outline={!show_io_panel}
                                onclick={() => show_io_panel = !show_io_panel}>
                            <Icon name="box-arrow-right" />
                        </Button>
                    </Popover>
                </ButtonGroup>
                <ButtonGroup>
                    <Popover title="Show details">
                        {#snippet value()}
                            <div>
                                <p>You may want to hide details when ordering your recipe.</p>
                                <p><em>It also invalidates the cache and runs the recipe.</em></p>
                                <p>Keybinding: <code>D</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                color="secondary"
                                outline={!ui.show_ingredient_details}
                                onclick={() => toggle_show_details()}>
                            <Icon name="binoculars" />
                        </Button>
                    </Popover>
                    <Popover title="Edit ingredients">
                        {#snippet value()}
                            <div>
                                <p>Enable/disable editing of ingredients.</p>
                                <p>Note that the editing of some options is always enabled (e.g., search keys in <strong>Graph</strong> and <strong>Table</strong>).</p>
                                <p><em>It also invalidates the cache and runs the recipe.</em></p>
                                <p>Keybinding: <code>E</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                color="secondary"
                                outline={ui.readonly_ingredients}
                                onclick={() => toggle_readonly_ingredients()}>
                            <Icon name="pencil" />
                        </Button>
                    </Popover>
                    <Popover title="Show ingredient header bars">
                        {#snippet value()}
                            <div>
                                <p>Show/hide ingredient header bars, and consequently enable/disable ingredient movement in the recipe.</p>
                                <p>You may want to hide ingredient header bars (and disable editing) when distributing your final recipe.</p>
                                <p>Keybinding: <code>B</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                color="secondary"
                                outline={!ui.show_ingredient_headers}
                                onclick={(event) => {
                                    if (/** @type {HTMLElement} */ (event.target).id === "number_of_hidden_headers_badge") {
                                        hidden_headers = true;
                                    } else {
                                        toggle_show_ingredient_headers();
                                    }
                                }}>
                            <Icon name="arrow-down-up" />
                            <Badge id="number_of_hidden_headers_badge">{$recipe ? Recipe.number_of_hidden_headers : 0}</Badge>
                        </Button>
                    </Popover>
                    <Popover title="Pause baking">
                        {#snippet value()}
                            <div>
                                <p>You may want to pause the baking of your recipe if it becomes too expensive.</p>
                                <p>Keybinding: <code>P</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm"
                                color={ui.pause_baking ? "danger" : "secondary"}
                                outline={!ui.pause_baking}
                                onclick={() => toggle_pause_baking()}
                                data-testid="RecipePanel-pause-baking"
                        >
                            <Icon name="pause-fill" />
                        </Button>
                    </Popover>
                </ButtonGroup>
                <ButtonGroup>
                    <Popover title="Safely load recipe">
                        {#snippet value()}
                            <div>
                                <p>Load a recipe from a URL without baking it.</p>
                                <p>Keybinding: <code>S</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm" onclick={() => safely_open_recipe = true}><Icon name="envelope-open" /></Button>
                    </Popover>
                    <Popover title="Copy short recipe URL">
                        {#snippet value()}
                            <div>
                                <p>Shorten recipe URL with a short URL (according to the options) and copy it in the clipboard.</p>
                                <p>Note that a GitHub API token with write permission is required (use an ad-hoc repository).</p>
                                <p><strong>Important!</strong> Don't include sensitive data in shortened recipes.</p>
                            </div>
                        {/snippet}
                        <Button size="sm" onclick={copy_short_url}>
                            <Icon name="arrows-angle-contract" />
                        </Button>
                    </Popover>
                    <Popover title="Copy recipe">
                        {#snippet value()}
                            <div>
                                <p>Copy the recipe URL in the clipboard.</p>
                                <p>The recipe also runs in a terminal, with Node: <code>npx asp-chef '&lt;recipe URL&gt;'</code></p>
                                <p>Keybinding: <code>C</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm" onclick={() => copy_to_clipboard()}><Icon name="clipboard-plus" /></Button>
                    </Popover>
                    <Popover title="Reload recipe">
                        {#snippet value()}
                            <div>
                                <p>Reload recipe from URL.</p>
                                <p>
                                    Your browser history keeps track of changes you do to your recipe.
                                    Moving back and forth in the history does not automatically reload the recipe.
                                    If you don't want to reload the page, you can use this button to reload just the recipe.
                                </p>
                                <p>Files on GitHub are downloaded again.</p>
                                <p>Keybinding: <code>R</code></p>
                            </div>
                        {/snippet}
                        <Button size="sm" onclick={_reload_recipe}><Icon name="arrow-repeat" /></Button>
                    </Popover>
                </ButtonGroup>
                <ButtonGroup>
                    <Popover title="Try version 2">
                        {#snippet value()}
                            <div>
                                <p>Open a copy of the recipe with the preview of ASP Chef 2, in a new tab.</p>
                                <p>This recipe and its link do not change.</p>
                            </div>
                        {/snippet}
                        <Button size="sm" onclick={open_in_new_version} data-testid="RecipePanel-new-version"><Icon name="stars" /> Try v2</Button>
                    </Popover>
                </ButtonGroup>
            </span>
        </CardTitle>
    </CardHeader>
    <CardBody class="p-0" style="background-color: lightgray;">
        {#if items.length === 0 && ui.recipe_input === '' && !settings.tour && settings.privacy_policy && !ui.tour}
            <Welcome />
        {:else if items.length === 0 && ui.recipe_input === '' && !first_visit && !settings.new_version && settings.privacy_policy && !ui.tour}
            <TryNewVersion />
        {/if}
        <section style="padding-bottom: 20em;" {@attach fromAction(dndzone, () => ({items, dragDisabled, flipDurationMs}))} onconsider={handleDndConsider} onfinalize={handleDndFinalize}>
            {#each items as item, index (item.id)}
                <div animate:flip="{{duration: flipDurationMs}}" class={{'mt-1': ui.show_ingredient_headers && !item.options.hide_header}}>
                    {#if Recipe.is_remote_javascript_operation(item.operation)}
                        <Javascript remote_name={item.operation} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.is_remote_recipe_operation(item.operation)}
                        <RecipeOperation remote_name={item.operation} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.has_operation_type(item.operation)}
                        <LazyOperation operation={item.operation} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.has_operation_type(`@deprecated/${item.operation}`)}
                        <LazyOperation operation={`@deprecated/${item.operation}`} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else}
                        <Nop id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} index={index} add_to_recipe={undefined} keybinding={undefined} />
                        <div class="alert-warning" style="color: white" data-fix-ingredient-index={index}>
                            <h5 class="alert-heading">Oops!</h5>
                            Unknown operation replaced by Nop: {item.operation}.
                            Can you fix it manually?
                            <InputGroup>
                                <Input rows={10} value={item.operation} />
                                <Button onclick={() => fix_ingredient(index, item.id)}>Fix</Button>
                            </InputGroup>
                        </div>
                    {/if}
                </div>
            {/each}
        </section>
    </CardBody>
</Card>

<OptionsModal bind:open={set_options} />
<SafelyLoadRecipeModal bind:open={safely_open_recipe} />
<HiddenHeadersModal bind:open={hidden_headers} />
