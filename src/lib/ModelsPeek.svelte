<script lang="ts">
    // The models after an ingredient, as text.
    import {format_models} from "$lib/core/pipeline";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";

    let {index}: {index: number} = $props();

    const MAX_LENGTH = 20000;   // of the text in the page

    const source = $derived($recipe.slice(0, index + 1).findLastIndex(ingredient => ingredient.options.apply));
    const text = $derived(ui.outputs[source] ? format_models(Recipe.models_after(source)) : '');
</script>

<pre class="models-peek" data-testid="ModelsPeek">{text.slice(0, MAX_LENGTH)}{text.length > MAX_LENGTH ? '\n...' : ''}</pre>

<style>
    .models-peek {
        max-height: 14rem;
        margin: 0 0 0.5rem;
        overflow: auto;
        font-size: 0.8125rem;
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
    }
</style>
