<script lang="ts">
    // The models after an ingredient.
    import ModelsView from "$lib/ModelsView.svelte";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";

    let {index}: {index: number} = $props();

    const source = $derived($recipe.slice(0, index + 1).findLastIndex(ingredient => ingredient.options.apply));
    const models = $derived(ui.outputs[source] ? Recipe.models_after(source) : []);
</script>

<div class="models-peek" data-testid="ModelsPeek">
    <ModelsView {models} />
</div>

<style>
    .models-peek {
        max-height: 20rem;
        margin: 0 0 0.5rem;
        overflow: auto;
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
        border-radius: var(--radius-box);
    }
</style>
