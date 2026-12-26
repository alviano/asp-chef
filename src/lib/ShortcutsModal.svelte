<script lang="ts">
    // All the keyboard shortcuts of the app, in one place.
    import {REDO, SHORTCUT, UNDO} from "$lib/shortcut";
    import {Modal, ModalBody, ModalHeader} from "$lib/ui";

    let {open = $bindable(false)}: {open?: boolean} = $props();

    const GROUPS: {title: string, note?: string, keys: [string, string][]}[] = [
        {title: 'Anywhere', keys: [
            [SHORTCUT, 'Find an operation or a command'],
            ['Esc', 'Leave the field in use, and select its ingredient'],
        ]},
        {title: 'Recipe', note: 'When no field is in use: press Esc first.', keys: [
            [UNDO, 'Undo a change of the ingredients'],
            [REDO, 'Do it again'],
            ['F', 'Find an operation in the list'],
            ['I', 'Go to the input'],
            ['V', 'Preview as a page'],
            ['C', 'Copy the link'],
            ['S', 'Open a link safely'],
            ['R', 'Reload the recipe'],
            ['P', 'Pause and resume baking'],
            ['E', 'Allow editing, or not'],
            ['O', 'Options'],
        ]},
        {title: 'Show and hide', keys: [
            ['←', 'Operations'],
            ['→', 'Input and output'],
            ['D', 'Ingredient details'],
            ['B', 'Title bars'],
            ['H', 'Inline help'],
            ['?', 'This list'],
        ]},
        {title: 'Scroll the recipe', keys: [
            ['↑ ↓', 'A little'],
            ['Page Up, Page Down', 'A page'],
            ['Home, End', 'Start and end'],
        ]},
        {title: 'In the list of operations', note: 'While its field is in use.', keys: [
            ['Enter', 'Add the first operation'],
            ['1 … 9, 0', 'Add the one with that number'],
            ['Alt+1 … Alt+0', 'Type the digit'],
        ]},
        {title: 'Ingredients', note: 'When no field is in use.', keys: [
            ['G', 'Select the last one in use'],
            ['J, K', 'Select the next, the previous'],
            ['7, 12', 'Select #7, #12'],
            ['+3, -3', 'Select 3 below, 3 above'],
            ['Enter', 'Edit the selected one'],
            ['Esc', 'Select nothing'],
            ['Shift (hold)', 'Show the buttons to remove them'],
        ]},
    ];

    const close = () => { open = false; };
</script>

<Modal isOpen={open} toggle={close}>
    <ModalHeader toggle={close}>Keyboard shortcuts</ModalHeader>
    <ModalBody>
        <div class="shortcuts" data-testid="Shortcuts">
            {#each GROUPS as {title, note, keys} (title)}
                <section>
                    <h3>{title}</h3>
                    {#if note}<p>{note}</p>{/if}
                    <dl>
                        {#each keys as [key, what] (key)}
                            <dt><kbd>{key}</kbd></dt>
                            <dd>{what}</dd>
                        {/each}
                    </dl>
                </section>
            {/each}
        </div>
        <p class="mt-3">The keys chosen by a recipe, with <strong>Keybinding</strong>, come before these.</p>
    </ModalBody>
</Modal>

<style>
    .shortcuts {
        columns: 2 12.5rem;
        column-gap: 1.5rem;
    }

    section {
        break-inside: avoid;
        padding-bottom: 1rem;
    }

    h3 {
        margin: 0 0 0.25rem;
        font-size: 0.875rem;
        font-weight: 600;
    }

    p {
        margin: 0 0 0.25rem;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    dl {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 0.25rem 0.75rem;
        margin: 0;
        font-size: 0.8125rem;
    }

    dd {
        margin: 0;
    }

    kbd {
        padding: 0 0.375rem;
        border: 1px solid var(--color-base-300);
        border-radius: 0.25rem;
        font-family: inherit;
        font-size: 0.75rem;
        color: var(--color-base-content);
        background-color: var(--color-hover);
        box-shadow: none;
    }
</style>
