<script lang="ts">
    // A few keys, those useful now: below the ingredient in use, or in the empty space below the recipe. All of them are in ShortcutsModal.svelte.
    import {interceptor_index} from "$lib/insertion";
    import {left_id, selected_index, selection} from "$lib/selection.svelte";
    import {SHORTCUT, SHORTCUT_ABOVE} from "$lib/shortcut";
    import {recipe} from "$lib/stores";

    interface Props {
        place?: 'end' | 'left' | 'right';   // below the recipe, or below an ingredient (IngredientGap.svelte)
        over?: boolean;     // at the end: in the space that the list of ingredients leaves there
    }

    let {place = 'end', over = false}: Props = $props();

    const is_added = $derived($recipe.some(({id}) => id === selection.added));
    const ALL: [string[], string] = [['?'], 'all shortcuts'];     // F is in the field to find an operation
    const REMOVE: [string[], string] = [['Shift ⌫'], 'remove'];

    const hints: [string[], string][] = $derived.by(() => {
        if (selection.focus === 'ingredient') {
            return [[['Esc'], 'back to the ingredient'], [[SHORTCUT_ABOVE, SHORTCUT], 'add above, after it']];
        } else if (is_added) {
            return [[[...selection.focus === 'elsewhere' ? ['Esc'] : [], 'G'], 'select the new ingredient'], [['Enter'], 'then edits it']];
        } else if (selection.focus === 'elsewhere') {
            return [[['Esc'], 'leave the field, to use the other keys'], [[SHORTCUT], 'add an ingredient']];
        } else if ($recipe.length === 0) {
            return [[[SHORTCUT], 'add the first ingredient'], [['I'], 'go to the input'], ALL];
        } else if (selection.id !== undefined && selected_index() !== -1) {
            return [[['J', 'K'], 'previous, next'], [['Enter'], 'edit'], [[SHORTCUT_ABOVE, SHORTCUT], 'add above, after it'], REMOVE, [['Esc'], 'deselect'], ALL];
        }
        const add: [string[], string] = [[SHORTCUT], interceptor_index($recipe) === -1 ? 'add at the end' : 'add at the line'];
        return $recipe.some(({id}) => id === left_id())
            ? [[['G'], 'select it again'], [['J', 'K'], 'previous, next'], add, REMOVE, ALL]
            : [[['G'], 'select an ingredient'], add, ALL];
    });
</script>

{#snippet list(some: typeof hints)}
    {#each some as [keys, what] (what)}
        <span class="hint">{#each keys as key (key)}<kbd class="key">{key}</kbd>{/each} {what}</span>
    {/each}
{/snippet}

{#if place === 'end'}
    <div class={['hints d-print-none', over && 'hints-over']} data-testid="ShortcutHints">
        <p>{@render list(hints)}</p>
    </div>
{:else}
    <!-- one line, without the list of all: a half at each side of the number of models -->
    {const half = $derived(Math.floor((hints.length - (hints.at(-1) === ALL ? 1 : 0)) / 2))}
    <p class="beside beside-{place} d-print-none" data-testid="ShortcutHints-{place}">
        {@render list(place === 'left' ? hints.slice(0, half) : hints.slice(half).filter(hint => hint !== ALL))}
    </p>
{/if}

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

    .beside.beside {
        grid-row: 1;
        gap: 0 1rem;
        height: 1.625rem;
        overflow: hidden;       /* those without room are in a second line, that is not seen */
        line-height: 1.625rem;
        font-size: 0.75rem;
        pointer-events: none;
    }

    .beside .hint {
        align-items: center;
    }

    .beside .key {
        font-size: 0.6875rem;
        line-height: 1rem;
    }

    .beside-left.beside {
        grid-column: 1;
        justify-content: flex-end;
        padding-right: 0.75rem;
    }

    .beside-right.beside {
        grid-column: 3;
        justify-content: flex-start;
        padding-left: 0.75rem;
    }

    /* the buttons of the gap are always there */
    @media (hover: none), (max-width: 48rem) {
        .beside.beside {
            display: none;
        }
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
