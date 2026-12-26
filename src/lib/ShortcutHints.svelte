<script lang="ts">
    // A few keys in the empty space below the recipe: those useful now. All of them are in ShortcutsModal.svelte.
    import {selected_index, selection} from "$lib/selection.svelte";
    import {SHORTCUT} from "$lib/shortcut";
    import {recipe} from "$lib/stores";

    let {over}: {over: boolean} = $props();     // in the space that the list of ingredients leaves at its end

    const hints: [string[], string][] = $derived.by(() => {
        const all: [string[], string] = [['?'], 'all shortcuts'];
        if (selection.focus === 'ingredient') {
            return [[['Esc'], 'back to the ingredient'], [[SHORTCUT], 'add after it']];
        } else if (selection.focus === 'elsewhere') {
            return [[['Esc'], 'leave the field, to use the other keys'], [[SHORTCUT], 'add an ingredient']];
        } else if ($recipe.length === 0) {
            return [[[SHORTCUT], 'add the first ingredient'], [['F'], 'look for it in the list'], [['I'], 'go to the input'], all];
        } else if (selection.id !== undefined && selected_index() !== -1) {
            return [[['J', 'K'], 'next, previous'], [['Enter'], 'edit'], [[SHORTCUT], 'add after it'], [['Esc'], 'deselect'], all];
        }
        return [[['G'], 'select an ingredient'], [[SHORTCUT], 'add one'], [['F'], 'look for it in the list'], all];
    });
</script>

<div class={['hints d-print-none', over && 'hints-over']} data-testid="ShortcutHints">
    <p>
        {#each hints as [keys, what] (what)}
            <span class="hint">{#each keys as key (key)}<kbd class="key">{key}</kbd>{/each} {what}</span>
        {/each}
    </p>
</div>

<style>
    .hints {
        padding: 1.5rem 0.75rem;
        pointer-events: none;   /* ingredients are dropped there */
    }

    /* the space is 20em: see RecipePanel.svelte */
    .hints-over {
        height: 19em;
        margin-top: -19em;
    }

    p {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem 1.25rem;
        margin: 0;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    .hint {
        display: inline-flex;
        align-items: baseline;
        gap: 0.375rem;
    }
</style>
