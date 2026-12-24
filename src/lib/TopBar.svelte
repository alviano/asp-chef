<script lang="ts">
    // The bar at the top of the page: name and state of the recipe, and everything that is about the whole recipe.
    // Also the keyboard shortcuts of these commands.
    import {resolve} from "$app/paths";
    import AboutModal from "$lib/AboutModal.svelte";
    import HiddenHeadersModal from "$lib/HiddenHeadersModal.svelte";
    import OptionsModal from "$lib/OptionsModal.svelte";
    import Palette from "$lib/Palette.svelte";
    import Popover from "$lib/Popover.svelte";
    import SafelyLoadRecipeModal from "$lib/SafelyLoadRecipeModal.svelte";
    import {Recipe} from "$lib/recipe";
    import {settings, ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Button, Icon, Menu} from "$lib/ui";
    import type {MenuGroup} from "$lib/ui/Menu.svelte";
    import {Utils} from "$lib/utils";
    import {keydown} from "dumbo-svelte";
    import {onDestroy, onMount} from "svelte";
    import {v4 as uuidv4} from "uuid";

    interface Props {
        /** What the recipe is doing: waiting for the user to stop typing, running, or nothing. */
        activity: 'waiting' | 'baking' | 'ready';
        show_operations: boolean;
        show_io_panel: boolean;
        reload_recipe: () => void;
        rerun_recipe: () => void;
    }

    let {activity, show_operations = $bindable(), show_io_panel = $bindable(), reload_recipe, rerun_recipe}: Props = $props();

    let set_options = $state(false);
    let safely_open_recipe = $state(false);
    let hidden_headers = $state(false);
    let about = $state(false);

    // the ingredients with errors, by index
    const errors = $derived(ui.errors_at_index.flatMap((error, index) => error ? [index] : []));
    const number_of_hidden_headers = $derived($recipe.filter(ingredient => ingredient.options.hide_header).length);

    function show_ingredient(index: number) {
        document.getElementById('recipe_ingredients')?.children[index]?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }

    function snackbar(message: string) {
        Utils.snackbar(message, {position: "top-left"});
    }

    function _reload_recipe() {
        Utils.forget_downloads();   // the user may have changed a file on GitHub
        reload_recipe();
        snackbar("Recipe reloaded!");
    }

    async function copy_to_clipboard() {
        await navigator.clipboard.writeText(Recipe.as_url());
        snackbar("URL ready to be pasted!");
    }

    async function copy_short_url() {
        Utils.confirm({
            message: `The recipe contains no sensitive information and I want to create a short URL (path ${settings.github_path}) for it.`,
            onconfirm: async () => {
                try {
                    const url = await Recipe.shorten_link(Recipe.as_url().replace("http://localhost:5188", "https://asp-chef.alviano.net"));
                    await navigator.clipboard.writeText(url);
                    snackbar("Short URL ready to be pasted!");
                } catch (error) {
                    snackbar(String(error));
                }
            },
        });
    }

    function toggle_readonly_ingredients() {
        ui.readonly_ingredients = !ui.readonly_ingredients;
        rerun_recipe();
    }

    function toggle_show_details() {
        ui.show_ingredient_details = !ui.show_ingredient_details;
        rerun_recipe();
    }

    function toggle_pause_baking() {
        ui.pause_baking = !ui.pause_baking;
        ui.errors_at_index.length = 0;
        Recipe.invalidate_cached_output(0);
        snackbar("Baking " + (ui.pause_baking ? "disabled" : "enabled"));
    }

    function remove_all() {
        Utils.confirm({
            message: "Remove all ingredients from the recipe?",
            onconfirm: () => {
                Recipe.remove_all_operations();
            }
        });
    }

    // the name is saved when it is complete (each change of the link is a step in the history of the browser)
    function on_name_change(event: Event) {
        ui.recipe_name = (event.target as HTMLInputElement).value.trim();
    }

    function on_name_keydown(event: KeyboardEvent) {
        const input = event.target as HTMLInputElement;
        if (event.key === 'Escape') {
            input.value = ui.recipe_name;
        }
        if (event.key === 'Escape' || event.key === 'Enter') {
            input.blur();
            event.stopPropagation();
        }
    }

    const shortcuts: Record<string, () => void> = {
        D: toggle_show_details,
        C: copy_to_clipboard,
        P: toggle_pause_baking,
        H: () => { ui.show_help = !ui.show_help; },
        E: toggle_readonly_ingredients,
        B: () => { ui.show_ingredient_headers = !ui.show_ingredient_headers; },
        O: () => { set_options = true; },
        S: () => { safely_open_recipe = true; },
        R: _reload_recipe,
    };

    const FIND = 'Find an operation or a command';
    const share_menu: MenuGroup[] = $derived([{entries: [
        {label: 'Copy link', icon: 'clipboard-plus', key: 'C', onclick: shortcuts.C, help: copy_link_help},
        {label: 'Copy short link', icon: 'arrows-angle-contract', onclick: copy_short_url, help: short_link_help},
    ]}]);

    const recipe_menu: MenuGroup[] = $derived([
        {entries: [
            {label: 'Open a link safely', icon: 'envelope-open', key: 'S', onclick: shortcuts.S,
                help: 'Load a recipe from a link without baking it.'},
            {label: 'Reload recipe', icon: 'arrow-repeat', key: 'R', onclick: shortcuts.R, help: reload_help},
            {label: FIND, icon: 'search', onclick: () => { ui.palette = {}; }},
        ]},
        {title: 'Show', entries: [
            {label: 'Operations', key: 'ArrowLeft', checked: show_operations, onclick: () => { show_operations = !show_operations; }},
            {label: 'Input and output', key: 'ArrowRight', checked: show_io_panel, onclick: () => { show_io_panel = !show_io_panel; }},
            {label: 'Ingredient details', key: 'D', checked: ui.show_ingredient_details, onclick: shortcuts.D,
                help: 'You may want to hide details when ordering your recipe. It also runs the recipe again.'},
            {label: 'Title bars', key: 'B', checked: ui.show_ingredient_headers, onclick: shortcuts.B, help: title_bars_help},
            {label: 'Inline help', key: 'H', checked: ui.show_help, onclick: shortcuts.H,
                help: 'Explanations like this one, on operations and main controls.'},
        ]},
        {entries: [
            {label: 'Hidden title bars...', icon: 'card-heading', onclick: () => { hidden_headers = true; },
                note: number_of_hidden_headers ? `${number_of_hidden_headers} hidden` : undefined,
                help: 'Choose the ingredients with a title bar.'},
            {label: 'Allow editing', key: 'E', checked: !ui.readonly_ingredients, onclick: shortcuts.E, help: editing_help},
            {label: 'Remote clingo', checked: settings.clingo_remote_on,
                onclick: () => { settings.clingo_remote_on = !settings.clingo_remote_on; },
                help: 'Replace clingo-wasm with native clingo served by a remote server.'},
            {label: 'Options', icon: 'gear', key: 'O', onclick: shortcuts.O,
                help: 'Set options of ASP Chef (saved in the local storage of your browser).'},
        ]},
        {entries: [
            {label: 'Take the tour', icon: 'signpost-split', href: `${resolve('/')}?tour`,
                help: 'Cook a small recipe, step by step (in a new tab).'},
            {label: 'Examples and tutorials', icon: 'book', href: '/s'},
            {label: 'What is ASP Chef?', icon: 'question-circle', onclick: () => { about = true; }},
        ]},
        {entries: [
            {label: 'Remove all ingredients', icon: 'trash', danger: true, onclick: remove_all},
        ]},
    ]);

    const keydown_uuid = uuidv4();
    onMount(() => {
        $keydown.push([keydown_uuid, (event) => {
            if (!Object.hasOwn(shortcuts, event.uKey)) {
                return false;
            }
            shortcuts[event.uKey]();
            return true;
        }]);
    });
    onDestroy(() => {
        $keydown = $keydown.filter(key_value => key_value[0] !== keydown_uuid);
    });
</script>

{#snippet copy_link_help()}
    <p>The link contains the whole recipe.</p>
    <p>It also runs in a terminal, with Node: <code>npx asp-chef '&lt;recipe URL&gt;'</code></p>
{/snippet}
{#snippet short_link_help()}
    <p>The recipe is saved on GitHub (according to the options), and a short link to it is copied.</p>
    <p>Note that a GitHub API token with write permission is required (use an ad-hoc repository).</p>
    <p><strong>Important!</strong> Don't include sensitive data in shortened recipes.</p>
{/snippet}
{#snippet reload_help()}
    <p>
        Your browser history keeps track of changes you do to your recipe, but moving back and forth in the history does not
        reload the recipe: do it from here, without reloading the page.
    </p>
    <p>Files on GitHub are downloaded again.</p>
{/snippet}
{#snippet title_bars_help()}
    <p>Without title bars, ingredients cannot be moved.</p>
    <p>You may want to hide them (and disable editing) when distributing your final recipe.</p>
{/snippet}
{#snippet editing_help()}
    <p>Some options can always be edited (e.g., search keys in <strong>Graph</strong> and <strong>Table</strong>).</p>
    <p>It also runs the recipe again.</p>
{/snippet}

<svelte:head>
    <title>{ui.recipe_name ? `${ui.recipe_name} - ASP Chef` : 'ASP Chef'}</title>
</svelte:head>

<header class="top-bar d-print-none" data-testid="TopBar">
    <!-- a new recipe: the page is loaded again also if only the part after # is different -->
    <a class="logo" href={resolve('/')} onclick={() => location.assign(resolve('/'))}>ASP Chef</a>
    {#if !ui.readonly_ingredients}
        <span class="recipe-name" data-value={ui.recipe_name || 'Name this recipe'}>
            <input type="text" value={ui.recipe_name} placeholder="Name this recipe" aria-label="Name of the recipe" maxlength="100"
                   size="1" autocomplete="off" oninput={(event) => {
                       event.currentTarget.parentElement.dataset.value = event.currentTarget.value || 'Name this recipe';
                   }} onchange={on_name_change} onkeydown={on_name_keydown} data-testid="TopBar-name" />
        </span>
    {:else if ui.recipe_name}
        <span class="recipe-name-fixed" data-testid="TopBar-name">{ui.recipe_name}</span>
    {/if}

    <div class="top-bar-end">
        <div data-testid="AspChef-baking-bar">
            <span class="d-test">{activity === 'baking' ? "Baking..." : "Ready!"}</span>
            {#if ui.pause_baking}
                <span class="recipe-status status-off"><Icon name="pause-fill" />Paused</span>
            {:else if activity === 'baking'}
                <span class="recipe-status status-busy"><Icon name="fire" />Baking...</span>
            {:else if activity === 'waiting'}
                <span class="recipe-status status-off"><Icon name="hourglass-split" />Heating the oven...</span>
            {:else if errors.length > 0}
                <button type="button" class="recipe-status status-error" title="Go to the error" onclick={() => show_ingredient(errors[0])}>
                    <Icon name="exclamation-triangle" />{errors.length === 1 ? '1 error' : `${errors.length} errors, the first`}
                    in #{errors[0] + 1}. {$recipe[errors[0]]?.operation}
                </button>
            {:else}
                <span class="recipe-status status-ready"><Icon name="check-lg" />Ready</span>
            {/if}
        </div>
        <Popover title={ui.pause_baking ? 'Resume baking' : 'Pause baking'}>
            {#snippet value()}
                <p>You may want to pause the baking of your recipe if it becomes too expensive.</p>
                <p>Keybinding: <code>P</code></p>
            {/snippet}
            <Button color={ui.pause_baking ? 'primary' : 'secondary'} onclick={toggle_pause_baking}
                    aria-label={ui.pause_baking ? 'Resume baking' : 'Pause baking'} data-testid="RecipePanel-pause-baking">
                <Icon name={ui.pause_baking ? 'play-fill' : 'pause-fill'} /><span class="top-bar-text">{ui.pause_baking ? 'Resume' : 'Pause'}</span>
            </Button>
        </Popover>
        <Menu label="Share the recipe" groups={share_menu} color="primary" data-testid="TopBar-share">
            <Icon name="box-arrow-up" /><span class="top-bar-text">Share</span>
        </Menu>
        <Menu label="Recipe menu" groups={recipe_menu} data-testid="TopBar-menu"><Icon name="three-dots" /></Menu>
    </div>
</header>

<OptionsModal bind:open={set_options} />
<SafelyLoadRecipeModal bind:open={safely_open_recipe} />
<HiddenHeadersModal bind:open={hidden_headers} />
<AboutModal bind:open={about} />
<Palette commands={[...share_menu, ...recipe_menu].flatMap(group => group.entries).filter(entry => entry.label !== FIND)} />

<style>
    .top-bar {
        flex: none;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-height: 3.25rem;
        padding: 0.375rem 1rem;
        background-color: var(--color-base-100);
        border-bottom: 1px solid var(--color-base-300);
    }

    .logo {
        flex: none;
        margin-right: 0.25rem;
        font-family: 'Rock Salt', cursive;
        font-size: 1.125rem;
        line-height: 2rem;
        color: var(--color-base-content);
        text-decoration: none;
    }

    /* the field is as wide as its text, that is also in the (invisible) ::after */
    .recipe-name {
        position: relative;
        display: inline-grid;
        min-width: 3rem;
        max-width: 28rem;
        font-size: 0.875rem;
        font-weight: 600;
        line-height: 1.375rem;
    }

    .recipe-name::after {
        content: attr(data-value);
        visibility: hidden;
        white-space: pre;
        overflow: hidden;
    }

    .recipe-name::after, .recipe-name input {
        grid-area: 1 / 1;
        min-width: 0;
        padding: 0.25rem 0.5rem;
        font: inherit;
        border: 1px solid transparent;
        border-radius: var(--radius-field);
    }

    .recipe-name input {
        width: 100%;
        color: inherit;
        background: transparent;
        text-overflow: ellipsis;
    }

    .recipe-name input::placeholder {
        font-weight: 400;
        color: var(--color-placeholder);
        opacity: 1;
    }

    .recipe-name input:hover {
        background-color: var(--color-hover);
    }

    .recipe-name input:focus {
        background-color: var(--color-base-100);
        border-color: var(--color-field);
        outline: 2px solid var(--color-primary);
        outline-offset: 1px;
    }

    .recipe-name-fixed {
        min-width: 0;
        overflow: hidden;
        font-size: 0.875rem;
        font-weight: 600;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .top-bar-end {
        flex: none;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-left: auto;
    }

    .recipe-status {
        display: inline-flex;
        align-items: center;
        gap: 0.375rem;
        min-height: 2rem;
        padding: 0 0.625rem;
        border-radius: var(--radius-field);
        font-size: 0.8125rem;
        white-space: nowrap;
        color: var(--color-secondary);
    }

    .status-ready {
        color: var(--color-link);
    }

    .status-busy {
        color: var(--color-warning);
    }

    .status-error {
        font-weight: 500;
        color: var(--color-error);
        background-color: var(--color-error-soft);
        cursor: pointer;
    }

    @media (max-width: 40rem) {
        .top-bar {
            flex-wrap: wrap;
            padding: 0.375rem 0.5rem;
        }

        .top-bar-text {
            display: none;
        }
    }
</style>
