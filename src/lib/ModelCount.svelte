<script lang="ts">
    // The number of models after an ingredient: a click shows them.
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";

    let {index, open = $bindable(false)}: {index: number, open?: boolean} = $props();

    // a skipped ingredient has no output: that of the previous ones goes on
    const source = $derived($recipe.slice(0, index + 1).findLastIndex(ingredient => ingredient.options.apply));
    // the ingredient shows its error, unless it has no title bar and no details
    const ingredient = $derived($recipe[source]);
    const error_is_shown = $derived(ingredient && ((ui.show_ingredient_headers && !ingredient.options.hide_header)
        || (ui.show_ingredient_details && ingredient.options.show)));
    const number_of_models = $derived(ui.outputs[source]?.models);
</script>

<span class="model-counts">
{#if ui.errors_at_index[source] && !error_is_shown}
    <span class="model-count model-count-error">{ui.stopped_at === source ? '1 error: the recipe stops here' : '1 error'}</span>
{/if}
{#if number_of_models !== undefined}
    <button type="button" class="model-count" title={open ? 'Hide the models' : 'Show the models here'} aria-expanded={open}
            onclick={() => { open = !open; }} data-testid="ModelCount">
        {number_of_models} {number_of_models === 1 ? 'model' : 'models'}
    </button>
{/if}
</span>

<style>
    .model-counts {
        display: inline-flex;
    }

    .model-count {
        padding: 0 0.625rem;
        border-radius: 99px;
        font-size: 0.75rem;
        line-height: 1.375rem;
        color: var(--color-secondary);
    }

    button.model-count {
        cursor: pointer;
    }

    button.model-count:hover, button.model-count[aria-expanded='true'] {
        color: var(--color-base-content);
        background-color: var(--color-base-300);
    }

    .model-count-error {
        color: var(--color-error);
    }
</style>
