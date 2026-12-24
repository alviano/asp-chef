<script lang="ts">
    // Between two ingredients (after that at `index`): the number of models, and a button to add an ingredient here.
    import ModelCount from "$lib/ModelCount.svelte";
    import ModelsPeek from "$lib/ModelsPeek.svelte";
    import {ui} from "$lib/state.svelte";
    import {Icon} from "$lib/ui";

    let {index}: {index: number} = $props();
    let open = $state(false);
</script>

<div class="ingredient-gap" data-testid="IngredientGap">
    <ModelCount {index} bind:open />
    <button type="button" class="gap-add" title="Add an ingredient here" aria-label="Add an ingredient after #{index + 1}"
            onclick={() => { ui.palette = {index: index + 1}; }}>
        <Icon name="plus-lg" />
    </button>
</div>
{#if open}
    <ModelsPeek {index} />
{/if}

<style>
    .ingredient-gap {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 1.625rem;
    }

    .gap-add {
        width: 1.375rem;
        height: 1.375rem;
        border-radius: 99px;
        font-size: 0.75rem;
        line-height: 1;
        color: var(--color-warning);
        cursor: pointer;
    }

    .gap-add:hover {
        background-color: var(--color-warning-soft);
    }

    @media (hover: hover) {
        .gap-add {
            opacity: 0;
        }

        .ingredient-gap:hover .gap-add, .gap-add:focus-visible {
            opacity: 1;
        }
    }
</style>
