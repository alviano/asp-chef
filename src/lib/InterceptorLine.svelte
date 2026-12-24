<script lang="ts">
    // The Interceptor of the recipe: a line where new ingredients go. InterceptorWire joins it to the operations.
    import ModelCount from "$lib/ModelCount.svelte";
    import ModelsPeek from "$lib/ModelsPeek.svelte";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Icon} from "$lib/ui";

    let {index}: {index: number} = $props();
    let open = $state(false);

    function remove() {
        if (index > 0) {    // if the recipe stops here, it still does
            Recipe.move_stop($recipe[index].id, $recipe[index - 1].id);
        }
        Recipe.remove_operation(index);
    }
</script>

<div class="interceptor-line" data-testid="Interceptor">
    <span class="dashes"></span>
    <span class="interceptor-text">
        <span class="interceptor-number">#{index + 1}.</span>
        {ui.hovered_operation ? `${ui.hovered_operation} goes here` : 'New ingredients go here'}
    </span>
    <ModelCount {index} bind:open />
    <span class="dashes"></span>
    <span aria-hidden="true" class="drag" title="Drag to move"
          onmouseenter={() => { ui.drag_disabled = false; }} onmouseleave={() => { ui.drag_disabled = true; }}><Icon name="grip-vertical" /></span>
    <button type="button" title="New ingredients go to the end of the recipe" aria-label="Remove the line: new ingredients go to the end"
            onclick={remove} data-testid="Interceptor-remove"><Icon name="x-lg" /></button>
</div>
{#if open}
    <ModelsPeek {index} />
{/if}

<style>
    .interceptor-line {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-height: 2rem;
        font-size: 0.8125rem;
        color: var(--color-warning);
    }

    .interceptor-text {
        font-weight: 500;
    }

    .interceptor-number {
        font-weight: 400;
    }

    .dashes {
        flex: 1;
        height: 2px;
        background: repeating-linear-gradient(90deg, var(--color-warning) 0 7px, transparent 7px 12px);
    }

    .drag {
        cursor: grab;
    }

    button {
        width: 1.625rem;
        height: 1.625rem;
        border-radius: var(--radius-field);
        cursor: pointer;
    }

    button:hover {
        background-color: var(--color-warning-soft);
    }
</style>
