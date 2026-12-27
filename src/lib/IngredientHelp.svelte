<script lang="ts">
    // The help of an operation, opened from its ingredient: below `anchor`, until Escape, a click outside or the x.
    import {tick} from "svelte";
    import {resolve} from "$app/paths";
    import {Icon, portal} from "$lib/ui";
    import {Recipe} from "$lib/recipe";

    interface Props {
        operation: string;
        anchor: () => HTMLElement | undefined;
        open: boolean;
    }

    let {operation, anchor, open = $bindable()}: Props = $props();

    let box: HTMLElement | undefined = $state();
    let position = $state({top: 0, right: 0, max_height: 0});
    const GAP = 6;
    const doc = $derived(Recipe.operation_doc(operation, true));

    $effect(() => {
        const rect = anchor()?.getBoundingClientRect();
        if (!open || !rect) {
            return;
        }
        // below the title, or above it if there is more room
        const below = window.innerHeight - rect.bottom - 2 * GAP;
        const max_height = Math.min(Math.max(below, rect.top - 2 * GAP), window.innerHeight * 0.6);
        position = {top: rect.bottom + GAP, right: Math.max(GAP, window.innerWidth - rect.right), max_height};
        void doc.then(tick, tick).then(() => {
            if (box && box.offsetHeight > below) {
                position.top = Math.max(GAP, rect.top - GAP - box.offsetHeight);
            }
        });
        box?.focus();
    });

    function close(focus_anchor: boolean) {
        open = false;
        if (focus_anchor) {
            anchor()?.querySelector<HTMLElement>('[data-testid=IngredientHeader-help], [data-testid=IngredientHeader-menu]')?.focus();
        }
    }

    function onkeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        }
    }

    function onpointerdown(event: PointerEvent) {
        const target = event.target as Element;
        // its button closes it, too
        if (open && !box?.contains(target) && !(anchor()?.contains(target) && target.closest('[data-testid=IngredientHeader-help]'))) {
            close(false);
        }
    }

    function onscroll(event: Event) {   // of the recipe: the box would stay there, far from its ingredient
        if ((event.target as Element).id === 'recipe_panel_column') {
            open = false;
        }
    }
</script>

<svelte:window onresize={() => { open = false; }} onpointerdowncapture={onpointerdown} onscrollcapture={onscroll} />

{#if open}
    <div {@attach portal} bind:this={box} role="dialog" tabindex="-1" aria-label="Help of {operation}" class="ingredient-help" {onkeydown}
         style="top: {position.top}px; right: {position.right}px; max-height: {position.max_height}px;" data-testid="IngredientHelp">
        <div class="ingredient-help-title">
            {operation}
            <button type="button" aria-label="Close the help" onclick={() => close(true)}><Icon name="x-lg" /></button>
        </div>
        <div class="ingredient-help-text">
            {#await doc}
                <em>Loading documentation...</em>
            {:then html}
                <!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized Markdown -->
                {@html html}
            {:catch}
                The documentation cannot be loaded.
            {/await}
            <a href="{resolve('/docs')}#{encodeURIComponent(operation)}" target="_blank">Full documentation</a>
        </div>
    </div>
{/if}

<style>
    .ingredient-help {
        position: fixed;
        z-index: 1060;
        display: flex;
        flex-direction: column;
        width: min(28rem, calc(100vw - 0.75rem));
        font-size: 0.8125rem;
        line-height: 1.5;
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
        border-radius: var(--radius-box);
        box-shadow: 0 0.5rem 1.5rem var(--color-shadow);
        outline: none;
    }

    .ingredient-help-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.5rem 0.5rem 0 1rem;
        font-weight: 600;
    }

    .ingredient-help-title button {
        width: 1.75rem;
        height: 1.75rem;
        border-radius: var(--radius-field);
        color: var(--color-secondary);
        cursor: pointer;
    }

    .ingredient-help-title button:hover {
        background-color: var(--color-hover);
    }

    .ingredient-help-text {
        overflow-y: auto;
        padding: 0.25rem 1rem 0.75rem;
        overflow-wrap: break-word;
    }
</style>
