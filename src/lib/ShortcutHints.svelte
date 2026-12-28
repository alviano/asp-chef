<script lang="ts">
    // A few keys, those useful now: below the ingredient in use, or in the empty space below the recipe. All of them are in ShortcutsModal.svelte.
    import {interceptor_index} from "$lib/insertion";
    import {next_index, outlined_index, place_index, selected_index, selected_range, selection} from "$lib/selection.svelte";
    import {MOVE_BRIEF, SHORTCUT, SHORTCUT_ABOVE} from "$lib/shortcut";
    import {recipe} from "$lib/stores";

    interface Props {
        place?: 'end' | 'left' | 'right';   // below the recipe, or below an ingredient (IngredientGap.svelte)
        over?: boolean;     // at the end: in the space that the list of ingredients leaves there
    }

    let {place = 'end', over = false}: Props = $props();

    const is_added = $derived($recipe.some(({id}) => id === selection.added));
    const ALL: [string[], string] = [['?'], 'all shortcuts'];     // F is in the field to find an operation
    const ESC: [string[], string] = [['Esc'], 'leave it'];

    const hints: [string[], string][] = $derived.by(() => {
        const at_end: [string[], string] = [[SHORTCUT], interceptor_index($recipe) === -1 ? 'add at the end' : 'add at the line'];
        void [selection.id, selection.anchor, selection.focus_id, selection.last];
        const add: [string[], string] = place_index() === -1 ? at_end : [[SHORTCUT_ABOVE, SHORTCUT], 'add above, after it'];
        if (selection.focus === 'ingredient') {
            return [[['Esc'], 'back to the ingredient'], add];
        } else if (selection.in_filter && $recipe.length > 0) {
            return [[['Tab'], is_added ? 'edit the new ingredient' : 'go to the recipe'], [['Enter'], 'add the first operation']];
        } else if (is_added) {
            return [[[...selection.focus === 'elsewhere' ? ['Esc'] : [], 'G'], 'select the new ingredient'], [['Enter'], 'then edits it']];
        } else if (selection.focus === 'elsewhere') {
            return [[['Esc'], 'leave the field, to use the other keys'], [[SHORTCUT], 'add an ingredient']];
        } else if ($recipe.length === 0) {
            return [[[SHORTCUT], 'add the first ingredient'], [['I'], 'go to the input'], ALL];
        }
        const range = selected_range();
        if (range && range.first < range.last) {
            return [[['Shift ↑↓'], 'more, fewer'], [[MOVE_BRIEF], 'move them'], [['Shift ⌫'], 'remove them'], ESC, ALL];
        } else if (outlined_index() !== -1) {      // the same keys in the same places, selected or not
            const is_selected = selected_index() !== -1;
            return [is_selected ? [['Enter'], 'edit'] : [['G'], 'select it again'], [['J', 'K'], 'previous, next'],
                add, [['Shift ⌫'], 'remove'], ...is_selected ? [ESC] : [], ALL];
        }
        return [[['G'], 'select an ingredient'], at_end, ALL];
    });

    // on the first ingredient there is no previous one, on the last one no next one (an effect: the page is up to date)
    let nowhere: string[] = $state.raw([]);
    $effect(() => {
        void $recipe;
        const index = outlined_index();
        nowhere = index === -1 ? [] : [...next_index(index, -1) === -1 ? ['J'] : [], ...next_index(index, 1) === -1 ? ['K'] : []];
    });
</script>

{#snippet list(some: typeof hints)}
    {#each some as [keys, what] (what)}
        <span class="hint">{#each keys as key (key)}<kbd class={['key', nowhere.includes(key) && 'nowhere']}>{key}</kbd>{/each} {what}</span>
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

    .nowhere {
        opacity: 0.4;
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
