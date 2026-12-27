<script lang="ts">
    // Ctrl K: finds an operation to add after the ingredient in use, or a command. Ctrl J, or Ctrl K again: above that ingredient.
    // Also opened by the + between two ingredients.
    import AddOperation from "$lib/AddOperation.svelte";
    import {describe_place, insertion_index, other_side} from "$lib/insertion";
    import {first_sentence, search} from "$lib/palette";
    import {found_sections, group_operations, groups_named, open_groups} from "$lib/operation_groups";
    import OperationGroupTitle from "$lib/OperationGroupTitle.svelte";
    import {find_operations} from "$lib/related_operations";
    import {Recipe} from "$lib/recipe";
    import {settings, ui} from "$lib/state.svelte";
    import {SHORTCUT, SHORTCUT_ABOVE, is_shortcut} from "$lib/shortcut";
    import {outlined_index, show_added} from "$lib/selection.svelte";
    import {has_mouse, show_part} from "$lib/phone.svelte";
    import {recipe} from "$lib/stores";
    import {Icon, Modal} from "$lib/ui";
    import type {MenuEntry} from "$lib/ui/Menu.svelte";
    import {tick, untrack} from "svelte";

    let {commands}: {commands: MenuEntry[]} = $props();

    let text = $state('');
    let selected = $state(0);
    let to_add: {operation: string, index: number} | undefined = $state.raw();
    let list: HTMLElement | undefined = $state();

    const usual_place = $derived(insertion_index($recipe, ui.palette?.index));
    const place = $derived(ui.palette?.above ? other_side(usual_place) : usual_place);
    const is_above = $derived(!!ui.palette?.above === (usual_place > 0));      // of the ingredient in use
    const place_text = $derived(ui.palette?.above && usual_place > 0 ? `above #${usual_place}. ${$recipe[usual_place - 1].operation}`
        : describe_place($recipe, place));
    const found_commands = $derived(ui.palette?.commands
        ? search(commands, command => command.label, text) : []);
    const names = $derived(ui.palette && !ui.readonly_ingredients ? Recipe.operations('') : []);
    const grouped = $derived(text.trim() === '' && settings.operations_order === 'groups');
    const by_name = $derived(find_operations(names, text));
    const named = $derived(text.trim() === '' ? [] : groups_named(names, text, by_name.related ? [] : by_name.operations));
    const sections = $derived.by(() => {
        if (grouped) {
            return group_operations(names, open_groups());
        }
        if (by_name.related && found_commands.length > 0) {
            return [];      // a command with that name is what they want
        }
        return found_sections(by_name.related && named.length > 0 ? [] : by_name.operations, named);
    });
    const operations = $derived(sections.flatMap(section => section.open ? section.operations : []));
    // a list for each group: the titles are buttons, that a list cannot have
    const lists = $derived([...sections.filter(({open}) => open).map(({id}) => `palette-${id}`),
        ...found_commands.length > 0 ? ['palette-commands'] : []].join(' ') || undefined);
    const start_of = (id: string) => sections.slice(0, sections.findIndex(section => section.id === id))
        .reduce((sum, section) => sum + (section.open ? section.operations.length : 0), 0);
    const number_of_results = $derived(operations.length + found_commands.length);

    function open() {
        const items = [...document.getElementById('recipe_ingredients')?.children ?? []];
        const in_use = items.findIndex(item => item.contains(document.activeElement));
        const index = ui.readonly_ingredients ? -1 : in_use !== -1 ? in_use : outlined_index();
        ui.palette = {commands: true, ...index !== -1 && {index: index + 1}};
    }

    function change_side() {
        if (ui.palette && $recipe.length > 0 && sections.length > 0) {
            ui.palette.above = !ui.palette.above;
        }
    }

    // after the dialog is moved to its place in the page (it would lose the focus)
    function focus(node: HTMLElement) {
        if (!matchMedia('(pointer: coarse)').matches || has_mouse()) {      // on a touch screen alone, the keyboard would cover the list
            tick().then(() => node.focus());
        }
    }

    function close() {
        ui.palette = undefined;
    }

    async function choose(position: number) {
        const operation = operations[position], command = found_commands[position - operations.length];
        const index = place;
        // from the + after an ingredient: above the line where the recipe stops, if any
        const previous = ui.palette?.index === undefined || ui.palette.above ? undefined : $recipe[index - 1]?.id;
        const length = $recipe.length;
        close();
        if (operation !== undefined) {
            to_add = {operation, index};
            await tick();
            to_add = undefined;
            await tick();
            await show_part('recipe');
            if (previous !== undefined && $recipe.length > length) {
                Recipe.move_stop(previous, $recipe[index].id);
            }
            if ($recipe.length > length) {      // Ctrl K goes on from the new one, and Enter edits it
                await show_added($recipe[index].id);
            }
        } else if (command?.href) {
            window.open(command.href, '_blank');
        } else {
            command?.onclick?.();
        }
    }

    async function select(position: number) {
        selected = (position + number_of_results) % Math.max(number_of_results, 1);
        await tick();
        list?.querySelector('[aria-selected="true"]')?.scrollIntoView({block: 'nearest'});
    }

    function onkeydown(event: KeyboardEvent) {
        if (event.key === 'ArrowDown') {
            select(selected + 1);
        } else if (event.key === 'ArrowUp') {
            select(selected - 1);
        } else if (event.key === 'Enter') {
            if (!event.isComposing) {
                choose(selected);
            }
        } else {
            return;     // Escape closes the dialog
        }
        event.preventDefault();
    }

    // also from the editors, that have the focus (capture: before their own shortcuts)
    function on_window_keydown(event: KeyboardEvent) {
        const above = is_shortcut(event, 'j');
        if (!above && !is_shortcut(event)) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (ui.palette) {
            if (!above || !is_above) {
                change_side();
            }
        } else if (!document.querySelector('dialog[open]')) {
            open();
            if (above && !is_above) {
                change_side();
            }
        }
    }

    const is_open = $derived(ui.palette !== undefined);
    $effect(() => {
        if (is_open) {
            text = '';
            selected = 0;
        }
    });

    // the descriptions are downloaded when their operations are in view
    const descriptions: Record<string, string> = $state({});
    function describe(operation: string) {
        return (node: HTMLElement) => {
            if (untrack(() => operation in descriptions)) {
                return;
            }
            const observer = new IntersectionObserver(async (entries) => {
                if (entries.some(entry => entry.isIntersecting)) {
                    observer.disconnect();
                    descriptions[operation] = await Recipe.operation_doc(operation, true, true).then(first_sentence, () => '');
                }
            }, {root: list, rootMargin: '200px'});
            observer.observe(node);
            return () => observer.disconnect();
        };
    }
</script>

<svelte:window onkeydowncapture={on_window_keydown} />

{#snippet result(position: number, name: string, is_operation: boolean, key: string | undefined)}
    <!-- svelte-ignore a11y_click_events_have_key_events (the keys are those of the field) -->
    <div role="option" tabindex="-1" id="palette-{position}" aria-selected={selected === position} class="palette-result"
         onclick={() => choose(position)} onpointermove={() => { selected = position; }}>
        <span class="palette-name">{name}</span>
        {#if is_operation}<span class="palette-help" {@attach describe(name)}>{descriptions[name] ?? ''}</span>{/if}
        {#if selected === position}<span class="palette-key">Enter</span>{:else if key}<span class="palette-key">{key}</span>{/if}
    </div>
{/snippet}

<Modal isOpen={ui.palette !== undefined} toggle={close} class="palette">
    <div class="palette-search">
        <Icon name="search" />
        <input type="text" bind:value={text} oninput={() => { selected = 0; }} {onkeydown} {@attach focus}
               placeholder={ui.readonly_ingredients ? 'Find a command' : ui.palette?.commands ? 'Find an operation or a command' : 'Find an operation'}
               aria-label="Find" role="combobox" aria-expanded="true" aria-controls={lists} autocomplete="off" spellcheck="false"
               aria-activedescendant={number_of_results ? `palette-${selected}` : undefined} data-testid="Palette-search" />
        <button type="button" class="palette-close" title="Close (Esc)" aria-label="Close" onclick={close} data-testid="Palette-close"><Icon name="x-lg" /></button>
    </div>
    {#if sections.length > 0}
        <div class="palette-title palette-place">
            <span data-testid="Palette-place" aria-live="polite">The new ingredient goes {place_text}</span>
            {#if $recipe.length > 0}
                <button type="button" class="palette-side" onclick={change_side} data-testid="Palette-side">
                    {is_above ? 'Put it after' : 'Put it above'} <span class="palette-key">{is_above ? SHORTCUT : SHORTCUT_ABOVE}</span>
                </button>
            {/if}
        </div>
    {/if}
    {#if by_name.related && named.length === 0 && operations.length > 0}
        <p class="palette-more" role="status" data-testid="Palette-related">No operation has this name. Maybe:</p>
    {/if}
    <div class="palette-results" bind:this={list}>
        {#each sections as section (section.id)}
            {const start = $derived(start_of(section.id))}
            <div>
                {#if grouped}
                    <!-- Enter adds the first one of the group just opened -->
                    <OperationGroupTitle {section} ontoggle={(open) => { selected = open ? start : 0; }} />
                {:else if section.title}
                    <div class="operations-title" aria-hidden="true">{section.title}</div>
                {/if}
                {#if section.open}
                    <div role="listbox" id="palette-{section.id}" aria-label={section.title || 'Operations'}>
                        {#each section.operations as operation, position (operation)}
                            {@render result(start + position, operation, true, undefined)}
                        {/each}
                    </div>
                {/if}
            </div>
        {/each}
        {#if found_commands.length > 0}
            <div class="palette-commands">
                <div class="palette-title" aria-hidden="true">Commands</div>
                <div role="listbox" id="palette-commands" aria-label="Commands">
                    {#each found_commands as command, position (command.label)}
                        {@render result(operations.length + position, command.label, false, command.key)}
                    {/each}
                </div>
            </div>
        {/if}
    </div>
    {#if number_of_results === 0 && sections.length === 0}
        <p class="palette-more">Nothing found.</p>
    {/if}
</Modal>

{#if to_add}
    <AddOperation {...to_add} />
{/if}

<style>
    :global(.modal-box.palette) {
        align-self: start;
        max-width: 38.75rem;
        margin-top: 12vh;
        padding: 0;
        overflow: hidden;
    }

    /* on a phone, a sheet from the bottom; its height does not change with the results */
    @media (max-width: 48rem) {
        :global(.modal-box.palette) {
            display: flex;
            flex-direction: column;
            align-self: end;
            width: 100%;
            max-width: none;
            height: 80dvh;
            max-height: 80dvh;
            margin: 0;
            border-radius: var(--radius-box) var(--radius-box) 0 0;
        }

        .palette-results.palette-results {
            flex: 1;
            max-height: none;
        }

        .palette-result.palette-result {
            flex-direction: column;
            align-items: stretch;
            gap: 0;
            padding-block: 0.5rem;
        }

        .palette-result .palette-name, .palette-result .palette-help {
            flex: none;
        }

        .palette-key {
            display: none;
        }
    }

    @media (pointer: coarse) {
        .palette-results :global(.operations-group) {
            padding-block: 0.75rem;
        }
    }

    /* on a tablet: rows for the fingers, and no keys */
    @media (min-width: 48.01rem) and (pointer: coarse) {
        .palette-result.palette-result {
            padding-block: 0.875rem;
        }

        .palette-key {
            display: none;
        }
    }

    .palette-search {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.875rem 1.25rem;
        border-bottom: 1px solid var(--color-base-300);
    }

    .palette-search input {
        flex: 1;
        min-width: 0;
        font-size: 1rem;
        background: transparent;
        outline: none;
    }

    .palette-search input::placeholder {
        color: var(--color-placeholder);
        opacity: 1;
    }

    .palette-results {
        max-height: 55vh;
        padding: 0.5rem;
        overflow-y: auto;
    }

    .palette-title {
        padding: 0.25rem 0.75rem;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    .palette-place {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0.25rem 1rem;
        padding: 0.625rem 1.25rem 0;
        color: var(--color-warning);
    }

    .palette-side {
        color: var(--color-link);
        cursor: pointer;
    }

    .palette-side:hover {
        text-decoration: underline;
    }

    .palette-commands:not(:first-child) {
        margin-top: 0.5rem;
        padding-top: 0.5rem;
        border-top: 1px solid var(--color-base-300);
    }

    .palette-result {
        display: flex;
        align-items: baseline;
        gap: 0.75rem;
        padding: 0.375rem 0.75rem;
        border-radius: var(--radius-field);
        font-size: 0.875rem;
        cursor: pointer;
    }

    .palette-result[aria-selected='true'] {
        background-color: var(--color-warning-soft);
    }

    .palette-commands .palette-result[aria-selected='true'] {
        background-color: var(--color-hover);
    }

    .palette-name {
        flex: 0 0 11rem;
        font-weight: 500;
        overflow-wrap: anywhere;
    }

    .palette-commands .palette-name {
        flex: 1;
    }

    .palette-help {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    .palette-close {
        width: 2rem;
        height: 2rem;
        margin-right: -0.5rem;
        border-radius: var(--radius-field);
        color: var(--color-secondary);
        cursor: pointer;
    }

    .palette-close:hover {
        background-color: var(--color-hover);
    }

    .palette-key {
        font-size: 0.75rem;
        color: var(--color-secondary);
    }

    .palette-more {
        margin: 0;
        padding: 0 1.25rem 0.75rem;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }
</style>
