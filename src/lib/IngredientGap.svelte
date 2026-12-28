<script lang="ts">
    // Between two ingredients (after that at `index`; -1: above the first one): the number of models and, under the pointer, a few small buttons.
    import {INTERCEPTOR} from "$lib/insertion";
    import {shown_errors} from "$lib/ingredient_errors.svelte";
    import ModelCount from "$lib/ModelCount.svelte";
    import QuietError from "$lib/QuietError.svelte";
    import ShortcutHints from "$lib/ShortcutHints.svelte";
    import ModelsPeek from "$lib/ModelsPeek.svelte";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {SHORTCUT, SHORTCUT_ABOVE} from "$lib/shortcut";
    import {RESTORE, STORE, store_above, store_name} from "$lib/stored";
    import {recipe} from "$lib/stores";
    import {is_phone} from "$lib/phone.svelte";
    import {Icon} from "$lib/ui";
    import Menu, {type MenuGroup} from "$lib/ui/Menu.svelte";

    let {index, hints = false}: {index: number, hints?: boolean} = $props();     // with the keys useful now
    let open = $state(false);
    const shown = $derived(shown_errors[$recipe[index]?.id]);
    const place = $derived(index === -1 ? 'at the start' : `after #${index + 1}`);

    // If the recipe stops after the ingredient at `index`, that line is below: what is added here is above it.
    async function add_here(operation: string, options: Record<string, any>) {
        const previous = $recipe[index]?.id;
        const id = await Recipe.add_operation(operation, options, index + 1);
        if (previous !== undefined) {
            Recipe.move_stop(previous, id);
        }
    }

    const add_interceptor = () => add_here(INTERCEPTOR, Recipe.common_default_options());
    const add_store = () => add_here(STORE, Recipe.operation_default_options(STORE));

    const store = $derived(store_above($recipe, index + 1));
    const add_restore = () => add_here(RESTORE, {...Recipe.operation_default_options(RESTORE), store: $recipe[store].id, echo: true});

    function swap() {
        const [first, second] = [$recipe[index], $recipe[index + 1]];
        Recipe.swap_operations(index, index + 1);
        if (first.options.stop && !second.options.stop) {     // the line does not move
            Recipe.move_stop(first.id, second.id);
        }
    }

    // on a phone, all in the menu of one button
    const entries: MenuGroup[] = $derived([{entries: [
        {label: 'Add an ingredient', icon: 'plus-lg', onclick: () => { ui.palette = {index: index + 1}; }},
        ...index !== -1 && index + 1 < $recipe.length ? [{label: `Swap #${index + 1} and #${index + 2}`, icon: 'arrow-down-up', onclick: swap}] : [],
        {label: 'Store the models', icon: 'bookmark-plus', onclick: add_store},
        ...store !== -1 ? [{label: `Restore the models of #${store + 1}`, icon: 'reply', onclick: add_restore}] : [],
        {label: 'New ingredients go here', icon: 'pin-angle', onclick: add_interceptor},
    ]}]);
</script>

<div class="ingredient-gap" data-testid={index === -1 ? 'IngredientGap-start' : 'IngredientGap'}>
    {#if index !== -1}
        <div class="gap-center">
            {#if shown?.quiet}<QuietError {shown} />{/if}
            <ModelCount {index} bind:open />
        </div>
    {/if}
    {#if hints && !shown?.quiet}
        <ShortcutHints place="left" />
        <ShortcutHints place="right" />
    {/if}
    {#if is_phone()}
    <span class="gap-buttons gap-menu">
        <Menu label="Add or change {place}" groups={entries} data-testid="IngredientGap-menu"><Icon name="plus-lg" /></Menu>
    </span>
    {:else}
    <span class="gap-buttons">
        <button type="button" class="gap-add" title="Add an ingredient here ({SHORTCUT} adds after the ingredient in use, {SHORTCUT_ABOVE} above it)" aria-label="Add an ingredient {place}"
                onclick={() => { ui.palette = {index: index + 1}; }}>
            <Icon name="plus-lg" />
        </button>
        {#if index !== -1 && index + 1 < $recipe.length}
            <button type="button" title="Swap these two ingredients" aria-label="Swap #{index + 1} and #{index + 2}" onclick={swap}>
                <Icon name="arrow-down-up" />
            </button>
        {/if}
        <button type="button" class="gap-add" title="Store the models here, to use them again below" aria-label="Store the models {place}"
                onclick={add_store} data-testid="IngredientGap-store">
            <Icon name="bookmark-plus" />
        </button>
        {#if store !== -1}
            <button type="button" class="gap-add" title="Restore here the models of {store_name($recipe, store)}: they are added to those of this place"
                    aria-label="Restore the models of #{store + 1} {place}" onclick={add_restore} data-testid="IngredientGap-restore">
                <Icon name="reply" />
            </button>
        {/if}
        <button type="button" class="gap-add" title="New ingredients go here, from now on" aria-label="New ingredients go {place}"
                onclick={add_interceptor}>
            <Icon name="pin-angle" />
        </button>
    </span>
    {/if}
</div>
{#if open}
    <ModelsPeek {index} />
{/if}

<style>
    /* the number is at the center, the buttons on its right */
    .ingredient-gap {
        display: grid;
        grid-template-columns: 1fr minmax(0, auto) 1fr;
        align-items: center;
        min-height: 1.625rem;
    }

    .gap-center {
        display: flex;
        justify-content: center;
        grid-column: 2;
        min-width: 0;
    }

    .gap-center > :global(.model-counts) {
        flex: none;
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

    .gap-menu :global(.btn) {
        color: var(--color-warning);
    }

    .gap-buttons .gap-add {
        color: var(--color-warning);
    }

    .gap-buttons .gap-add:hover {
        background-color: var(--color-warning-soft);
    }

    /* room for the fingers */
    @media (max-width: 48rem), (pointer: coarse) {
        .ingredient-gap {
            grid-template-columns: minmax(0, auto) 1fr;
            padding: 0.125rem 0.75rem;
        }

        .gap-center {
            grid-column: 1;
        }

        .gap-buttons {
            grid-column: 2;
            justify-content: flex-end;
        }

        .gap-buttons button {
            width: 2.5rem;
            height: 2.25rem;
            font-size: 0.875rem;
        }
    }

    @media (hover: hover) {
        .gap-buttons {
            isolation: isolate;     /* showing them while the recipe scrolls costs less */
            opacity: 0;
        }

        .ingredient-gap:hover .gap-buttons, .gap-buttons:has(:focus-visible) {
            opacity: 1;
        }

        .ingredient-gap:is(:hover, :has(.gap-buttons :focus-visible)) > :global(.beside-right) {
            opacity: 0;
        }
    }
</style>
