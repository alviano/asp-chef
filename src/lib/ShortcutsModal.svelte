<script lang="ts">
    // All the keyboard shortcuts of the app, in one place.
    import {COPY, CUT, MOVE, PASTE, REDO, SHORTCUT, SHORTCUT_ABOVE, UNDO} from "$lib/shortcut";
    import {Modal, ModalBody, ModalHeader} from "$lib/ui";

    let {open = $bindable(false)}: {open?: boolean} = $props();

    const GROUPS: {title: string, note?: string, keys: [string, string][]}[] = [
        {title: 'Anywhere', keys: [
            [SHORTCUT, 'Find an operation or a command: it goes after the ingredient in use'],
            [SHORTCUT_ABOVE, 'Find an operation: it goes above the ingredient in use'],
            ['Esc', 'Leave the field in use, and select its ingredient'],
        ]},
        {title: 'Recipe', note: 'When no field is in use: press Esc first.', keys: [
            [UNDO, 'Undo a change of the recipe or of the input'],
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
            ['↑ ↓', 'A little, if no ingredient is selected'],
            ['Page Up, Page Down', 'A page'],
            ['Home, End', 'Start and end'],
        ]},
        {title: 'In the list of operations', note: 'While its field is in use.', keys: [
            ['Enter', 'Add the first operation'],
            ['1 … 9, 0', 'Add the one with that number'],
            ['Alt+1 … Alt+0', 'Type the digit'],
            ['Tab', 'Edit the ingredient just added, or the last one in use'],
        ]},
        {title: 'Ingredients', note: 'When no field is in use.', keys: [
            ['G', 'Select the last one in use, or just added'],
            ['J, K', 'Select the previous, the next'],
            ['↑, ↓', 'The same, if one is selected'],
            ['Shift+↑, Shift+↓', 'Select more, or fewer: also Shift+click on a title'],
            [MOVE, 'Move what is selected, or the last one in use'],
            ['7, 12', 'Select #7, #12'],
            ['+3, -3', 'Select 3 below, 3 above'],
            ['Enter', 'Edit the selected one'],
            ['X', 'Skip what is selected, or the last one in use, or use it again'],
            [`${COPY}, ${CUT}`, 'Copy, cut what is selected'],
            [PASTE, 'Add what was copied, or the ingredients of a link, below what is selected'],
            ['Shift+Backspace', 'Remove the selected one, or the last one in use'],
            ['Esc', 'Leave the selected one: G selects it again'],
            ['Shift (hold)', 'Show the buttons to remove them, and to clear the input'],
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
                            <dt><kbd class="key">{key}</kbd></dt>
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
</style>
