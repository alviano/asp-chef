<script lang="ts">
    // Between two ingredients (after that at `index`; -1: above the first one): the number of models and, under the pointer, a few small buttons.
    import {INTERCEPTOR} from "$lib/insertion";
    import ModelCount from "$lib/ModelCount.svelte";
    import ModelsPeek from "$lib/ModelsPeek.svelte";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Icon} from "$lib/ui";

    let {index}: {index: number} = $props();
    let open = $state(false);
    const place = $derived(index === -1 ? 'at the start' : `after #${index + 1}`);
</script>

<div class="ingredient-gap" data-testid={index === -1 ? 'IngredientGap-start' : 'IngredientGap'}>
    {#if index !== -1}
        <ModelCount {index} bind:open />
    {/if}
    <span class="gap-buttons">
        <button type="button" class="gap-add" title="Add an ingredient here" aria-label="Add an ingredient {place}"
                onclick={() => { ui.palette = {index: index + 1}; }}>
            <Icon name="plus-lg" />
        </button>
        {#if index + 1 < $recipe.length}
            {#if index !== -1}
                <button type="button" title="Swap these two ingredients" aria-label="Swap #{index + 1} and #{index + 2}"
                        onclick={() => Recipe.swap_operations(index, index + 1)}>
                    <Icon name="arrow-down-up" />
                </button>
            {/if}
            <button type="button" class="gap-add" title="New ingredients go here, from now on" aria-label="New ingredients go {place}"
                    onclick={() => Recipe.add_operation(INTERCEPTOR, Recipe.common_default_options(), index + 1)}>
                <Icon name="pin-angle" />
            </button>
        {/if}
    </span>
</div>
{#if open}
    <ModelsPeek {index} />
{/if}

<style>
    /* the number is at the center, the buttons on its right */
    .ingredient-gap {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        min-height: 1.625rem;
    }

    .ingredient-gap > :global(.model-count) {
        grid-column: 2;
    }

    .gap-buttons {
        display: flex;
        grid-row: 1;
        grid-column: 3;
        gap: 0.125rem;
        padding-left: 0.25rem;
    }

    .gap-buttons button {
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 99px;
        font-size: 0.75rem;
        line-height: 1;
        color: var(--color-secondary);
        cursor: pointer;
    }

    .gap-buttons button:hover {
        background-color: var(--color-base-300);
    }

    .gap-buttons .gap-add {
        color: var(--color-warning);
    }

    .gap-buttons .gap-add:hover {
        background-color: var(--color-warning-soft);
    }

    @media (hover: hover) {
        .gap-buttons {
            opacity: 0;
        }

        .ingredient-gap:hover .gap-buttons, .gap-buttons:has(:focus-visible) {
            opacity: 1;
        }
    }
</style>
