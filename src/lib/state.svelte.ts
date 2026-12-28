// Application state shared by components and modules, as runes.
// The recipe itself is in the `recipe` store of `$lib/stores`: it is replaced as a whole, and must not be proxied
// (its options are sent to web workers).
import type {ClingoFailure} from "$lib/core/clingo_errors";
import type {PageColors, Place} from "$lib/view";
import {browser} from '$app/env';
import {consts} from '$lib/consts';
import {v4 as uuidv4} from 'uuid';

// State of the current session, not persisted.
export const ui = $state({
    pause_baking: false,
    show_ingredient_details: true,
    show_ingredient_headers: true,
    input_place: 'side' as Place,
    output_place: 'side' as Place,
    // the ingredient (id) after which they are, in the recipe or on its page (default: at the start and at the end)
    input_after: undefined as string | undefined,
    output_after: undefined as string | undefined,
    show_help: true,
    readonly_ingredients: false,
    drag_disabled: true,
    tour: false,    // the guided tour is running
    whats_new: false,   // the window about version 2 is open
    page_colors: 'light' as PageColors,     // of the recipe as a page, chosen by its author
    opening: false,     // the recipe of the link is not read yet: whether it is a page is unknown
    recipe_name: '',    // optional: shown in the top bar and as title of the page
    recipe_input: '',
    encode_input: false,
    decode_output: false,
    // index of the ingredient being processed (-1 before the input is processed, the recipe length when done)
    processing_index: 1,
    // error messages of the ingredients, by index
    errors_at_index: [] as string[],
    // of clingo, for each ingredient: the recipe goes on
    warnings_at_index: [] as ClingoFailure[][],
    // the ingredient whose error stopped the recipe
    stopped_at: undefined as number | undefined,
    // of the input, that stopped the recipe
    input_error: undefined as unknown,
    // number of models in the output of the ingredients, by index; a new object for each new output
    outputs: [] as ({models: number} | undefined)[],
    // the search of operations and commands is open; `index`: where the operation goes (default: where new ingredients go);
    // `above`: above the ingredient before that place; `commands`: also them;
    palette: undefined as {index?: number, above?: boolean, commands?: boolean} | undefined,
    open_options: {} as Record<string, boolean>,    // ingredients (ids) whose list of options is open
    hovered_operation: undefined as string | undefined,     // in the list of operations
});

function stored(key: string): string | null {
    return browser ? localStorage.getItem(key) : null;
}

function stored_int_in_range(key: string, min: number, max: number, default_value: number): number {
    const value = Number(stored(key) ?? NaN);
    return value >= min && value <= max ? value : default_value;
}

function stored_json(key: string) {
    return JSON.parse(stored(key) || '{}');
}

// Settings of the user, persisted in the local storage of the browser.
export const settings = $state({
    privacy_policy: stored('privacy-policy') ?? '',
    // 'done' when the welcome was answered; not a first visit for who accepted the privacy policy before the tour existed
    tour: stored('tour') ?? (stored('privacy-policy') ? 'done' : ''),
    // '2' when the user knows what is new in version 2: from the start, if the first visit is in this version
    news: stored('news') ?? (stored('tour') === 'done' || (stored('tour') === null && stored('privacy-policy')) ? '' : '2'),
    theme: (stored('theme') ?? '') as '' | 'light' | 'dark',    // of the editor; '': as the system
    operations_panel_width: stored_int_in_range('operations-panel-width', consts.OPERATIONS_PANEL_MIN_VALUE, consts.OPERATIONS_PANEL_MAX_VALUE, consts.OPERATIONS_PANEL_DEFAULT_VALUE),
    io_panel_width: stored_int_in_range('io-panel-width', consts.IO_PANEL_MIN_VALUE, consts.IO_PANEL_MAX_VALUE, consts.IO_PANEL_DEFAULT_VALUE),
    // on a tablet held upright: see phone.svelte.ts
    tablet_operations_width: stored_int_in_range('tablet-operations-width', consts.OPERATIONS_PANEL_MIN_VALUE, consts.OPERATIONS_PANEL_MAX_VALUE, consts.TABLET_OPERATIONS_DEFAULT_VALUE),
    tablet_io_width: stored_int_in_range('tablet-io-width', consts.IO_PANEL_MIN_VALUE, consts.IO_PANEL_MAX_VALUE, consts.TABLET_IO_DEFAULT_VALUE),
    input_height: stored_int_in_range('input-height', consts.INPUT_HEIGHT_MIN_VALUE, consts.INPUT_HEIGHT_MAX_VALUE, consts.INPUT_HEIGHT_DEFAULT_VALUE),
    baking_delay: stored_int_in_range('baking-delay', consts.BAKING_DELAY_MIN_VALUE, consts.BAKING_DELAY_MAX_VALUE, consts.BAKING_DELAY_DEFAULT_VALUE),
    registered_javascript: stored_json('registered-javascript') as Record<string, unknown>,
    registered_python: stored_json('registered-python') as Record<string, unknown>,
    registered_recipes: stored_json('registered-recipes') as Record<string, unknown>,
    operations_order: (stored('operations-order') === 'name' ? 'name' : 'groups') as 'groups' | 'name',
    open_groups: stored_json('open-groups') as string[],     // see operation_groups.ts: it can be anything
    recent_operations: stored_json('recent-operations') as string[],     // see recent_operations.ts: it can be anything
    clingo_remote_uuid: stored('clingo-remote-uuid') || uuidv4(),
    clingo_remote_on: stored('clingo-remote-on') === 'true',
    clingo_64: stored('clingo-64') === 'true',      // clingo with 64-bit addresses: up to 16 GB of memory, not 4
    server_url: stored('server-url') || 'http://localhost:8000',
    github_api_token: stored('github-api-token') || '',
    github_username: stored('github-username') || '',
    github_repository: stored('github-repository') || '',
    github_path: stored('github-slug') || '',
});

type Setting = keyof typeof settings;

// local storage key of each setting, and whether an empty value is saved
const STORAGE: Record<Setting, [string, 'string' | 'json', boolean]> = {
    privacy_policy: ['privacy-policy', 'string', false],
    tour: ['tour', 'string', true],
    news: ['news', 'string', false],
    theme: ['theme', 'string', true],
    operations_panel_width: ['operations-panel-width', 'string', false],
    io_panel_width: ['io-panel-width', 'string', false],
    tablet_operations_width: ['tablet-operations-width', 'string', false],
    tablet_io_width: ['tablet-io-width', 'string', false],
    input_height: ['input-height', 'string', false],
    baking_delay: ['baking-delay', 'string', true],
    registered_javascript: ['registered-javascript', 'json', true],
    registered_python: ['registered-python', 'json', true],
    registered_recipes: ['registered-recipes', 'json', true],
    operations_order: ['operations-order', 'string', true],
    open_groups: ['open-groups', 'json', true],
    recent_operations: ['recent-operations', 'json', true],
    clingo_remote_uuid: ['clingo-remote-uuid', 'string', true],
    clingo_remote_on: ['clingo-remote-on', 'string', true],
    clingo_64: ['clingo-64', 'string', true],
    server_url: ['server-url', 'string', true],
    github_api_token: ['github-api-token', 'string', true],
    github_username: ['github-username', 'string', true],
    github_repository: ['github-repository', 'string', true],
    github_path: ['github-slug', 'string', true],
};

if (browser) {
    // saves each setting when it changes (and once at startup, e.g., the generated clingo_remote_uuid)
    $effect.root(() => {
        for (const [setting, [key, format, save_empty]] of Object.entries(STORAGE) as [Setting, typeof STORAGE[Setting]][]) {
            $effect(() => {
                const value = settings[setting];
                if (!value && !save_empty) {
                    return;
                }
                localStorage.setItem(key, format === 'json' ? JSON.stringify(value) : '' + value);
            });
        }
    });
}

// Reactive views of the options of the ingredients, given to their components: bindings to their properties
// (bind:value={options.x}) update the component, and are not reported as non-reactive by Svelte.
// The view of an options object is created once; the recipe replaces the options of an ingredient on every edit
// (Recipe.edit_operation), and the new object gets a new view. Writes go to the view, never to the recipe: store
// them with Recipe.edit_operation, which saves a plain snapshot (the recipe is sent to web workers).
const options_views = new WeakMap<object, object>();

export function reactive_options<T extends object>(options: T): T {
    let view = options_views.get(options) as T | undefined;
    if (view === undefined) {
        view = to_state(options);
        options_views.set(options, view);
    }
    return view;
}

function to_state<T>(value: T): T {
    const res = $state(value);
    return res;
}

// a plain deep copy, also of reactive state (for modules other than .svelte and .svelte.ts)
export function snapshot<T>(value: T): T {
    return $state.snapshot(value) as T;
}
