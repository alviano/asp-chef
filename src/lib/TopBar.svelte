<script lang="ts">
    // The bar at the top of the page: name and state of the recipe, and everything that is about the whole recipe.
    // Also the keyboard shortcuts of these commands.
    import { supports_64_bits } from '$lib/core/clingo6';
    import {resolve} from "$app/paths";
    import {version, version_text} from "$lib/app_version";
    import AboutModal from "$lib/AboutModal.svelte";
    import logo_mark from "$lib/images/logo-mark.webp";
    import ReportModal from "$lib/ReportModal.svelte";
    import WhatsNew from "$lib/WhatsNew.svelte";
    import {show_error, show_ingredient} from "$lib/error_marks.svelte";
    import HiddenHeadersModal from "$lib/HiddenHeadersModal.svelte";
    import OptionsModal from "$lib/OptionsModal.svelte";
    import Palette from "$lib/Palette.svelte";
    import Popover from "$lib/Popover.svelte";
    import SafelyLoadRecipeModal from "$lib/SafelyLoadRecipeModal.svelte";
    import {NAMES, page_place, PANELS, place_of} from "$lib/places.svelte";
    import ShareModal from "$lib/ShareModal.svelte";
    import {recipe_history} from "$lib/history.svelte";
    import {REDO, UNDO} from "$lib/shortcut";
    import UndoButtons from "$lib/UndoButtons.svelte";
    import ShortcutsModal from "$lib/ShortcutsModal.svelte";
    import {toggle_pause_baking} from "$lib/pause";
    import {Recipe} from "$lib/recipe";
    import {settings, ui} from "$lib/state.svelte";
    import {is_phone, is_tablet, show_part} from "$lib/phone.svelte";
    import {recipe} from "$lib/stores";
    import {address_in_v1} from "$lib/core/versions";
    import {is_dark, toggle_dark} from "$lib/theme.svelte";
    import {Button, Icon, Menu} from "$lib/ui";
    import type {MenuEntry, MenuGroup} from "$lib/ui/Menu.svelte";
    import {Utils} from "$lib/utils";
    import {PAGE} from "$lib/view";
    import {keydown} from "dumbo-svelte";
    import {onDestroy, onMount, tick} from "svelte";
    import {v4 as uuidv4} from "uuid";

    interface Props {
        /** What the recipe is doing: waiting for the user to stop typing, running, or nothing. */
        activity: 'waiting' | 'baking' | 'ready';
        show_operations: boolean;
        show_io_panel: boolean;     // Input or Output are at the side
        toggle_io_panel: () => void;
        /** The recipe is shown as a page: only a small menu, on the recipe. */
        page_view: boolean;
        reload_recipe: () => void;
        rerun_recipe: () => void;
    }

    let {activity, show_operations = $bindable(), show_io_panel, toggle_io_panel, page_view, reload_recipe, rerun_recipe}: Props = $props();

    let set_options = $state(false);
    let safely_open_recipe = $state(false);
    let hidden_headers = $state(false);
    let about = $state(false);
    let report = $state(false);
    let share = $state(false);
    let show_shortcuts = $state(false);

    // the ingredients with errors, by index
    const errors = $derived(ui.errors_at_index.flatMap((error, index) => error ? [index] : []));
    const number_of_hidden_headers = $derived($recipe.filter(ingredient => ingredient.options.hide_header).length);

    function show_input_error() {
        const place = Recipe.places_of_error(ui.input_error)[0];
        return place ? show_error(place) : show_part('input');
    }

    function snackbar(message: string, options = {}) {
        Utils.snackbar(message, {position: "top-left", ...options});
    }

    function _reload_recipe() {
        Utils.forget_downloads();   // the user may have changed a file on GitHub
        reload_recipe();
        snackbar("Recipe reloaded!", {color: 'success'});
    }

    async function copy_link(url: string) {
        await navigator.clipboard.writeText(url);
        snackbar("URL ready to be pasted!", {color: 'success'});
    }

    function copy_short_link(long_url: string) {
        Utils.confirm_short_link(long_url, `The recipe contains no sensitive information and I want to create a short URL (path ${settings.github_path}) for it.`, async () => {
            try {
                const url = await Recipe.shorten_link(long_url.replace("http://localhost:5188", "https://asp-chef.alviano.net"));
                await navigator.clipboard.writeText(url);
                snackbar("Short URL ready to be pasted!", {color: 'success'});
            } catch (error) {
                snackbar(String(error), {color: 'error'});
            }
        });
    }

    function toggle_readonly_ingredients() {
        ui.readonly_ingredients = !ui.readonly_ingredients;
        rerun_recipe();
    }

    /** From a page to the editor, with all its panels. */
    function edit_page() {
        ui.readonly_ingredients = false;
        ui.show_ingredient_headers = true;
        ui.show_help = true;
        show_operations = true;
        if (!show_io_panel) {
            toggle_io_panel();
        }
        rerun_recipe();
    }

    /** The small menu of a page is in the recipe, and scrolls with it. */
    function in_recipe(node: HTMLElement) {
        tick().then(() => document.getElementById('recipe_panel_column')?.prepend(node));
        return () => node.remove();
    }

    // It must not cover a control (e.g., the last button of a slider) or a long title: then it has its own row, above the recipe. The
    // ingredients are loaded and shown little by little: it is checked a few times after the recipe ran.
    let page_bar: HTMLElement | undefined = $state();
    let own_row = $state(false);
    function lines_of(element: Element): DOMRect[] {    // of its text, not of the whole row
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()];
    }

    function check_page_bar() {
        const menu = page_bar?.getBoundingClientRect();
        const column = document.getElementById('recipe_panel_column');
        own_row ||= menu !== undefined && [...column.querySelectorAll('.recipe-panel :is(button, a, input, select, .cm-editor)')]
            .map(control => control.getBoundingClientRect())
            .concat([...column.querySelectorAll('.recipe-panel :is(h1, h2, h3, h4, h5, h6, p, li)')].flatMap(lines_of))
            .some(rect => rect.width > 0 && rect.left < menu.right && rect.right > menu.left && rect.top < menu.bottom && rect.bottom > menu.top);
    }
    $effect(() => {
        if (page_view && activity === 'ready') {
            const timeouts = [50, 500, 2000].map(delay => setTimeout(check_page_bar, delay));
            return () => timeouts.forEach(clearTimeout);
        }
    });

    function toggle_show_details() {
        ui.show_ingredient_details = !ui.show_ingredient_details;
        rerun_recipe();
    }

    function toggle_pause() {
        toggle_pause_baking();
        snackbar("Baking " + (ui.pause_baking ? "disabled" : "enabled"));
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
        C: () => copy_link(Recipe.as_url()),
        P: toggle_pause,
        H: () => { ui.show_help = !ui.show_help; },
        E: () => { if (page_view) { edit_page(); } else { toggle_readonly_ingredients(); } },
        B: () => { ui.show_ingredient_headers = !ui.show_ingredient_headers; },
        O: () => { set_options = true; },
        S: () => { safely_open_recipe = true; },
        R: _reload_recipe,
        '?': () => { if (!page_view) { show_shortcuts = true; } },
        V: () => { if (!page_view) { preview_page(); } },    // a page is already what readers see
    };

    const FIND = 'Find an operation or a command';
    const about_entry: MenuEntry = {label: 'What is ASP Chef?', icon: 'question-circle', note: version, onclick: () => { about = true; },
        help: `${version_text}.`};
    const report_entry: MenuEntry = {label: 'Report or suggest', icon: 'chat-left-text', onclick: () => { report = true; }, testid: 'TopBar-report'};
    const reload_entry: MenuEntry = $derived({label: 'Reload recipe', icon: 'arrow-repeat', key: 'R', onclick: shortcuts.R, help: reload_help});

    // the menu of a page: all that readers see of the app
    const page_menu: MenuGroup[] = $derived([
        {entries: [
            {label: 'Edit this recipe', icon: 'sliders', key: 'E', onclick: edit_page, testid: 'Page-edit'},
            {label: 'Copy link', icon: 'clipboard-plus', key: 'C', onclick: shortcuts.C},
            {...reload_entry, help: undefined},
        ]},
        {entries: [report_entry, {...about_entry, help: undefined}]},
    ]);

    const share_commands: MenuGroup = $derived({entries: [
        {label: 'Share', icon: 'box-arrow-up', onclick: () => { share = true; }},
        {label: 'Copy link', icon: 'clipboard-plus', key: 'C', onclick: shortcuts.C},
    ]});

    // rarely used: they are in the options, and here for Ctrl K
    const clingo_commands: MenuGroup = $derived({entries: [
        {label: 'Remote clingo', checked: settings.clingo_remote_on,
            onclick: () => { settings.clingo_remote_on = !settings.clingo_remote_on; },
            help: 'Replace the clingo of this page with native clingo served by a remote server.'},
        ...(supports_64_bits() ? [{label: 'More memory for clingo', checked: settings.clingo_64,
            onclick: () => { settings.clingo_64 = !settings.clingo_64; },
            help: 'Up to 16 GB, if your computer has it, instead of 4 GB. Clingo is a bit slower.'}] : []),
    ]});

    const recipe_menu: MenuGroup[] = $derived([
        {entries: [
            {label: 'Open a link safely', icon: 'envelope-open', key: 'S', onclick: shortcuts.S,
                help: 'Load a recipe from a link without baking it.'},
            reload_entry,
            {label: 'Preview as a page', icon: 'eye', key: 'V', onclick: shortcuts.V, testid: 'TopBar-preview',
                help: 'What readers see if you share the recipe as a page, in a new tab. For other choices, and the link, use Share.'},
            {label: FIND, icon: 'search', onclick: () => { ui.palette = {commands: true}; },
                help: 'Type a part of its name: operations are added to the recipe, commands are those of this menu.'},
        ]},
        {title: 'Show', entries: [
            ...(is_phone() ? [] : [     // on a phone, there are no columns
                {label: 'Operations', key: 'ArrowLeft', checked: show_operations, onclick: () => { show_operations = !show_operations; },
                    help: 'The list at the left, to add ingredients.'},
            ]),
            ...PANELS.map(panel => ({label: NAMES[panel], checked: place_of(panel) !== 'hidden', onclick: () => {
                const place = place_of(panel) === 'hidden' ? 'side' : 'hidden';
                if (panel === 'input') { ui.input_place = place; } else { ui.output_place = place; }
            }, help: panel === 'input' ? 'The panel with the models that enter the recipe. They are still used if it is hidden.'
                : 'The panel with the models that leave the recipe.'})),
            {label: 'Ingredient details', key: 'D', checked: ui.show_ingredient_details, onclick: shortcuts.D,
                help: 'You may want to hide details when ordering your recipe. It also runs the recipe again.'},
            {label: 'Title bars', key: 'B', checked: ui.show_ingredient_headers, onclick: shortcuts.B, help: title_bars_help},
            {label: 'Dark colors', checked: is_dark(), onclick: toggle_dark, testid: 'RecipePanel-dark',
                help: 'Of the editor, in this browser. As your system, until you change them here.'},
            {label: 'Inline help', key: 'H', checked: ui.show_help, onclick: shortcuts.H,
                help: 'Explanations like this one, on operations and main controls.'},
        ]},
        {entries: [
            {label: 'Hidden title bars...', icon: 'card-heading', onclick: () => { hidden_headers = true; },
                note: number_of_hidden_headers ? `${number_of_hidden_headers} hidden` : undefined,
                help: 'Choose the ingredients with a title bar.'},
            {label: 'Allow editing', key: 'E', checked: !ui.readonly_ingredients, onclick: shortcuts.E, help: editing_help},
            {label: 'Options', icon: 'gear', key: 'O', onclick: shortcuts.O,
                help: 'Set options of ASP Chef (saved in the local storage of your browser).'},
        ]},
        {entries: [
            {label: 'Take the tour', icon: 'signpost-split', href: `${resolve('/')}?tour`,
                help: 'Cook a small recipe, step by step (in a new tab).'},
            {label: 'Keyboard shortcuts', icon: 'keyboard', key: '?', onclick: shortcuts['?'], help: 'All the keys, for the recipe and for the selected ingredients.'},
            {label: 'Examples and tutorials', icon: 'book', href: '/s', help: 'Recipes to open and change (in a new tab).'},
            {label: "What's new in version 2", icon: 'stars', onclick: () => { ui.whats_new = true; },
                help: 'What changed from version 1, and where to find what you used.'},
            // only in the site: elsewhere there is no other version
            ...(import.meta.env.VITE_ALL_VERSIONS === 'true' ? [{label: 'Open in version 1', icon: 'clock-history', onclick: open_in_v1,
                help: 'A copy of this recipe in the previous version, in a new tab. This one does not change.'}] : []),
            report_entry,
            about_entry,
        ]},
        {entries: [
            ...(recipe_history.undo.length > 0 && !ui.readonly_ingredients ? [{label: 'Undo', icon: 'arrow-counterclockwise', key: UNDO,
                onclick: () => Recipe.undo(), help: `Last change: ${recipe_history.undo.at(-1).label}.`}] : []),
            ...(recipe_history.redo.length > 0 && !ui.readonly_ingredients ? [{label: 'Redo', icon: 'arrow-clockwise', key: REDO,
                onclick: () => Recipe.undo(true), help: `Undone: ${recipe_history.redo.at(-1).label}.`}] : []),
            {label: 'Remove all ingredients', icon: 'trash', danger: true, onclick: () => Recipe.remove_all_operations(),
                help: 'The input is not removed. You can undo it.'},
        ]},
    ]);

    /** As the preview in the window to share, with its first choices. */
    function preview_page() {
        window.open(Recipe.link_with_view({...PAGE, page_colors: ui.page_colors, input_place: page_place('input'), output_place: page_place('output')}),
            '_blank', 'noopener');
    }

    function open_in_v1() {
        window.open(address_in_v1(new URL(Recipe.as_url()).hash.slice(1)), '_blank', 'noopener');
    }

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

{#snippet state()}
    <div data-testid="AspChef-baking-bar">
        <span class="d-test">{activity === 'baking' ? "Baking..." : "Ready!"}</span>
        {#if ui.pause_baking}
            <span class="recipe-status status-paused"><Icon name="pause-fill" />Paused</span>
        {:else if activity === 'baking'}
            <span class="recipe-status status-busy"><Icon name="fire" /><span class="top-bar-text">Baking...</span></span>
        {:else if activity === 'waiting'}
            <span class="recipe-status status-off status-waiting"><Icon name="hourglass-split" /><span class="top-bar-text">Heating the oven...</span></span>
        {:else if errors.length > 0}
            <button type="button" class="recipe-status status-error" title="Go to the error" aria-label={is_phone() ? `Go to the error in #${errors[0] + 1}` : undefined} onclick={() => show_ingredient(errors[0])}>
                <Icon name="exclamation-triangle" />
                {#if is_phone()}
                    #{errors[0] + 1}
                {:else}
                    {errors.length === 1 ? '1 error' : `${errors.length} errors, the first`} in #{errors[0] + 1}. {$recipe[errors[0]]?.operation}
                {/if}
            </button>
        {:else if ui.input_error}
            <button type="button" class="recipe-status status-error" title="Go to the error" aria-label={is_phone() ? 'Go to the error in the input' : undefined} onclick={() => show_input_error()}>
                <Icon name="exclamation-triangle" />
                {is_phone() ? 'Input' : '1 error in the input'}
            </button>
        {:else}
            <span class="recipe-status status-ready"><Icon name="check-lg" /><span class="top-bar-text">Ready</span></span>
        {/if}
    </div>
{/snippet}

<svelte:head>
    <title>{ui.recipe_name ? `${ui.recipe_name} - ASP Chef` : 'ASP Chef'}</title>
</svelte:head>

{#if page_view}
    <div class={['page-bar d-print-none', own_row && 'page-bar-row']} data-testid="PageBar" bind:this={page_bar} {@attach in_recipe}>
        {@render state()}
        {#if ui.pause_baking}
            <Button color="primary" onclick={toggle_pause} aria-label="Resume baking"><Icon name="play-fill" /> Run</Button>
        {/if}
        <Menu label="Menu of the page" groups={page_menu} data-testid="PageBar-menu"><Icon name="three-dots" /></Menu>
    </div>
{:else}
<header class="top-bar d-print-none" data-testid="TopBar">
    <!-- a new recipe: the page is loaded again also if only the part after # is different -->
    <a class="logo" href={resolve('/')} onclick={() => location.assign(resolve('/'))} aria-label="ASP Chef">
        <img src={logo_mark} alt="" width="32" height="32" /><span class="logo-name">ASP Chef</span>
    </a>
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

    <!-- on a phone it is in UndoNotice.svelte; always there, as screen readers announce what is added to it -->
    {#if !is_phone()}
        <span class="undo-message" role="status">
            {#if recipe_history.notice && !ui.readonly_ingredients}<span title={recipe_history.notice} data-testid="UndoNotice">{recipe_history.notice}</span>{/if}
        </span>
    {/if}

    <div class="top-bar-end">
        {@render state()}
        {#if is_tablet() && !ui.readonly_ingredients}
            <Button color="secondary" class="top-bar-add" onclick={() => { ui.palette = {}; }} aria-label="Add an ingredient" data-testid="TopBar-add">
                <Icon name="plus-lg" />Add
            </Button>
        {/if}
        {#if !is_phone() && !ui.readonly_ingredients}<UndoButtons />{/if}
        <Popover title={ui.pause_baking ? 'Resume baking' : 'Pause baking'}>
            {#snippet value()}
                <p>You may want to pause the baking of your recipe if it becomes too expensive.</p>
                <p>Keybinding: <code>P</code></p>
            {/snippet}
            <Button color={ui.pause_baking ? 'primary' : 'secondary'} onclick={toggle_pause}
                    aria-label={ui.pause_baking ? 'Resume baking' : 'Pause baking'} data-testid="RecipePanel-pause-baking">
                <Icon name={ui.pause_baking ? 'play-fill' : 'pause-fill'} /><span class="top-bar-text">{ui.pause_baking ? 'Resume' : 'Pause'}</span>
            </Button>
        </Popover>
        <Button color="primary" onclick={() => { share = true; }} aria-label="Share the recipe" data-testid="TopBar-share">
            <Icon name="box-arrow-up" /><span class="top-bar-text">Share</span>
        </Button>
        <Menu label="Recipe menu" groups={recipe_menu} data-testid="TopBar-menu"><Icon name="three-dots" /></Menu>
    </div>
</header>
{/if}

<OptionsModal bind:open={set_options} />
<SafelyLoadRecipeModal bind:open={safely_open_recipe} />
<HiddenHeadersModal bind:open={hidden_headers} />
<AboutModal bind:open={about} />
<ReportModal bind:open={report} />
<WhatsNew />
<ShortcutsModal bind:open={show_shortcuts} />
<ShareModal bind:open={share} {copy_link} {copy_short_link} />
<Palette commands={(page_view ? page_menu : [share_commands, ...recipe_menu, clingo_commands]).flatMap(group => group.entries).filter(entry => entry.label !== FIND)} />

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
        display: flex;
        align-items: center;
        gap: 0.5rem;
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

    /* in the empty space of the bar: as much of it as there is */
    .undo-message {
        flex: 1 1 0;
        min-width: 0;
        overflow: hidden;
        font-size: 0.8125rem;
        text-align: right;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--color-secondary);
    }

    .top-bar-end {
        flex: none;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-left: auto;
    }

    /* on the top right corner of a page; the state is shown only if there is something to say */
    .page-bar {
        position: absolute;
        top: 0.5rem;
        right: 1rem;
        z-index: 6;
        display: flex;
        align-items: center;
        gap: 0.25rem;
        border-radius: var(--radius-field);
        background-color: color-mix(in srgb, var(--color-base-100) 85%, transparent);
    }

    .page-bar-row {
        position: static;
        justify-content: flex-end;
        padding: 0.375rem 1rem 0;
    }

    .page-bar .status-ready, .page-bar .status-waiting {
        display: none;
    }

    .page-bar .status-busy {
        animation: appear 0s 1s both;   /* not for a moment */
    }

    @keyframes appear {
        from { visibility: hidden; }
        to { visibility: visible; }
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

    .status-paused {
        font-weight: 500;
        color: var(--color-warning);
        background-color: var(--color-warning-soft);
    }

    .status-error {
        font-weight: 500;
        color: var(--color-error);
        background-color: var(--color-error-soft);
        cursor: pointer;
    }

    .top-bar :global(.top-bar-add) {
        color: var(--color-warning);
    }

    @media (max-width: 48rem) {
        .top-bar {
            gap: 0.25rem;
            padding: 0.375rem 0.5rem;
        }

        .top-bar .top-bar-text {
            display: none;
        }

        /* the room is for the name of the recipe */
        .top-bar .logo-name {
            display: none;
        }

        .top-bar .recipe-name, .top-bar .recipe-name-fixed {
            flex: 0 1 auto;
            min-width: 0;
        }

        .top-bar .top-bar-end {
            flex: none;
        }
    }
</style>
