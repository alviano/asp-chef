<script lang="ts">
    // Ctrl K (or the + between two ingredients): finds an operation to add, or a command.
    import AddOperation from "$lib/AddOperation.svelte";
    import {describe_place, insertion_index} from "$lib/insertion";
    import {first_sentence, search} from "$lib/palette";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Icon, Modal} from "$lib/ui";
    import type {MenuEntry} from "$lib/ui/Menu.svelte";
    import {tick, untrack} from "svelte";

    let {commands}: {commands: MenuEntry[]} = $props();

    let text = $state('');
    let selected = $state(0);
    let to_add: {operation: string, index: number} | undefined = $state.raw();
    let list: HTMLElement | undefined = $state();

    const place = $derived(insertion_index($recipe, ui.palette?.index));
    const operations = $derived(ui.palette && !ui.readonly_ingredients ? search(Recipe.operations(''), name => name, text) : []);
    // from the + only an operation makes sense
    const found_commands = $derived(ui.palette && ui.palette.index === undefined
        ? search(commands, command => command.label, text) : []);
    const number_of_results = $derived(operations.length + found_commands.length);

    function open(index?: number) {
        text = '';
        selected = 0;
        ui.palette = {index};
    }

    // after the dialog is moved to its place in the page (it would lose the focus)
    function focus(node: HTMLElement) {
        if (!matchMedia('(pointer: coarse)').matches) {     // on a touch screen, the keyboard would cover the list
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
        const previous = ui.palette?.index === undefined ? undefined : $recipe[index - 1]?.id;
        const length = $recipe.length;
        close();
        if (operation !== undefined) {
            to_add = {operation, index};
            await tick();
            to_add = undefined;
            await tick();
            if (previous !== undefined && $recipe.length > length) {
                Recipe.move_stop(previous, $recipe[index].id);
            }
            document.getElementById('recipe_ingredients')?.children[index]?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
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
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    function on_window_keydown(event: KeyboardEvent) {
        const ctrl = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
        if (!ctrl || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (ui.palette) {
            close();
        } else if (!document.querySelector('dialog[open]')) {
            open();
        }
    }

    // the + sets the place only
    $effect(() => {
        if (ui.palette) {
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
               placeholder={ui.readonly_ingredients ? 'Find a command' : ui.palette?.index === undefined ? 'Find an operation or a command' : 'Find an operation'}
               aria-label="Find" role="combobox" aria-expanded="true" aria-controls="palette-results" autocomplete="off" spellcheck="false"
               aria-activedescendant={number_of_results ? `palette-${selected}` : undefined} data-testid="Palette-search" />
        <button type="button" class="palette-close" title="Close (Esc)" aria-label="Close" onclick={close} data-testid="Palette-close"><Icon name="x-lg" /></button>
    </div>
    {#if operations.length > 0}
        <div class="palette-title palette-place" id="palette-place" data-testid="Palette-place">The new ingredient goes {describe_place($recipe, place)}</div>
    {/if}
    <div class="palette-results" id="palette-results" role="listbox" aria-label="Results" bind:this={list}>
        {#if operations.length > 0}
            <div role="group" aria-labelledby="palette-place">
                {#each operations as operation, position (operation)}
                    {@render result(position, operation, true, undefined)}
                {/each}
            </div>
        {/if}
        {#if found_commands.length > 0}
            <div role="group" aria-labelledby="palette-commands" class="palette-commands">
                <div class="palette-title" id="palette-commands">Commands</div>
                {#each found_commands as command, position (command.label)}
                    {@render result(operations.length + position, command.label, false, command.key)}
                {/each}
            </div>
        {/if}
    </div>
    {#if number_of_results === 0}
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
        scrollbar-width: thin;
        scrollbar-color: var(--color-placeholder) transparent;
    }

    .palette-title {
        padding: 0.25rem 0.75rem;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    .palette-place {
        padding: 0.625rem 1.25rem 0;
        color: var(--color-warning);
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
