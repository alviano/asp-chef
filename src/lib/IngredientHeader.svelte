<script lang="ts">
    // The title bar of an ingredient; if `floating`, a small bar for ingredients without title bar.
    import {Button, Icon, Menu} from "$lib/ui";
    import {recipe} from "$lib/stores";
    import {is_phone} from "$lib/phone.svelte";
    import {ui} from "$lib/state.svelte";
    import IngredientHelp from "$lib/IngredientHelp.svelte";
    import Popover from "$lib/Popover.svelte";
    import {Recipe} from "$lib/recipe";
    import {shift} from "$lib/shift.svelte";

    interface Props {
        operation: string;
        index: number;
        options: Record<string, any>;
        floating?: boolean;
    }

    let {operation, index, options, floating = false}: Props = $props();

    // the ingredients after the first that stops the recipe are not run
    const not_run = $derived($recipe.slice(0, index).some(ingredient => ingredient.options.stop) || index > (ui.stopped_at ?? Infinity));

    const add_interceptor = (where: number) => Recipe.add_operation('Interceptor', Recipe.common_default_options(), where);

    let pointed = $state(false);    // only this one changes with Shift: every capital letter typed in a long recipe has it

    // the title bar is dragged from everywhere, but its buttons; on touch screens only from the grip (the rest scrolls)
    function over(event: PointerEvent) {
        // also if the key was pressed in another window; without it nothing is known, as Chromium does not tell the keys
        // in the events it sends when something changes under a still pointer
        shift.down ||= event.shiftKey;
        pointed = true;
        const target = event.target as Element;
        ui.drag_disabled = event.pointerType === 'mouse' ? target.closest('.ingredient-actions, button, a') !== null
            : target.closest('.drag') === null;
    }

    let help = $state(false);
    let header: HTMLElement | undefined = $state();

    const menu = $derived([
        {entries: [
            {label: 'Move up', icon: 'arrow-up', testid: 'IngredientHeader-move-up', disabled: index <= 0,
                onclick: () => Recipe.swap_operations(index - 1, index)},
            {label: 'Move down', icon: 'arrow-down', testid: 'IngredientHeader-move-down', disabled: index + 1 >= $recipe.length,
                onclick: () => Recipe.swap_operations(index, index + 1)},
            {label: 'Duplicate', icon: 'copy', testid: 'IngredientHeader-duplicate', onclick: () => Recipe.duplicate_operation(index),
                help: 'Add a copy of the ingredient below it.'},
        ]},
        {title: 'New ingredients go', entries: [
            {label: 'Above this one', icon: 'box-arrow-in-up', testid: 'IngredientHeader-interceptor-above',
                onclick: () => add_interceptor(index), help: 'Add an Interceptor above the ingredient: new ingredients are added there.'},
            {label: 'Below this one', icon: 'box-arrow-in-down', testid: 'IngredientHeader-interceptor-below',
                onclick: () => add_interceptor(index + 1), help: 'Add an Interceptor below the ingredient: new ingredients are added there.'},
        ]},
        {title: 'Show', entries: [
            {label: 'Details', checked: options.show, testid: 'IngredientHeader-show',
                onclick: () => Recipe.toggle_show_operation(index), help: 'Options and results of the ingredient.'},
            {label: 'Title bar', checked: !options.hide_header, testid: 'IngredientHeader-hide-header',
                onclick: () => Recipe.toggle_hide_header_operation(index),
                help: 'Without it, point at the ingredient to have a small bar, or choose the title bars from the menu of the recipe.'},
        ]},
        {entries: [
            {label: 'Allow editing', checked: !options.readonly, testid: 'IngredientHeader-readonly',
                onclick: () => Recipe.toggle_readonly_operation(index), help: 'If not active, only the results are shown.'},
            {label: 'Go on if it fails', checked: options.on_error === 'continue', testid: 'IngredientHeader-on-error',
                onclick: () => Recipe.toggle_continue_on_error(index), help: 'An error does not stop the recipe, which goes on without the models that failed.'},
            // in the title bar there are two buttons, if there is room
            ...(floating || is_phone() ? [
                {label: 'Skip this ingredient', checked: !options.apply, onclick: () => Recipe.toggle_apply_operation(index)},
                {label: 'Stop the recipe here', checked: options.stop, onclick: () => Recipe.toggle_stop_at_operation(index)},
            ] : []),
        ]},
        {entries: [
            {label: `Help of ${operation}`, icon: 'question-circle', testid: 'IngredientHeader-help-entry', onclick: () => { help = true; }},
        ]},
        {entries: [
            {label: 'Remove', icon: 'trash', danger: true, testid: 'IngredientHeader-remove', note: is_phone() ? undefined : 'Shift+click',
                onclick: () => Recipe.remove_operation(index),
                help: is_phone() ? undefined : 'Faster: hold Shift, and click on the bin that replaces the button of this menu.'},
        ]},
    ]);
</script>

{#snippet actions()}
    <!-- with Shift, the button to remove covers the one of the menu (still there for the keyboard: Shift+Tab goes back to it) -->
    <span class="ingredient-end">
        <span class="ingredient-remove">
            <Button size="sm" color="danger" tabindex="-1" title="Remove" aria-label="Remove #{index + 1}. {operation}" data-testid="IngredientHeader-shift-remove"
                    onclick={(event: MouseEvent) => { if (event.shiftKey) { Recipe.remove_operation(index); } }}>
                <Icon name="trash" />
            </Button>
        </span>
        <span class="ingredient-more">
            <Menu label="More actions for #{index + 1}. {operation}" title="More actions" groups={menu} size="sm" data-testid="IngredientHeader-menu">
                <Icon name="three-dots" />
            </Menu>
        </span>
    </span>
    <IngredientHelp {operation} anchor={() => header} bind:open={help} />
{/snippet}

<div class={['ingredient-header', floating && 'ingredient-header-floating', pointed && shift.down && 'with-shift', shift.everywhere && 'with-shift-everywhere']} role="presentation" bind:this={header}
     onpointerover={over} onpointerleave={() => { ui.drag_disabled = true; pointed = false; }}>
    <span aria-hidden="true" class="drag">
        <Icon name="grip-vertical" />
    </span>
    <h5 class="ingredient-name">
        <span class="ingredient-number">#{index + 1}.</span>
        {operation}{options.name ? ": " + options.name : ""}
        {#if operation.startsWith("@deprecated")}
            <span title="Deprecated operation! Check the documentation for details."><Icon name="exclamation-triangle" /></span>
        {/if}
    </h5>
    {#if floating}
        <Button size="sm" onclick={() => Recipe.toggle_hide_header_operation(index)}>Show title bar</Button>
        {@render actions()}
    {:else}
        {#if ui.processing_index === index}
            <span class="ingredient-tag tag-busy">Running</span>
        {:else if not_run}
            <span class="ingredient-tag">Not run</span>
        {:else if ui.processing_index < index}
            <span class="ingredient-tag">Waiting</span>
        {:else if !options.apply}
            <span class="ingredient-tag">Skipped</span>
        {/if}
        {#if ui.errors_at_index[index] && !(options.show && ui.show_ingredient_details)}
            <span class="ingredient-tag tag-error">Error</span>
        {/if}
        {#if options.on_error === 'continue'}
            <span class="ingredient-tag" title="An error does not stop the recipe">Goes on if it fails</span>
        {/if}
        <span class="ingredient-actions">
            {#if options.apply}{#if !is_phone()}
                <span class="ingredient-hover-actions">
                    <Button size="sm" title="Help" aria-label="Help of {operation}" aria-expanded={help} onclick={() => { help = !help; }} data-testid="IngredientHeader-help">
                        <Icon name="question-lg" />
                    </Button>
                    <Popover title="Skip this ingredient" value="Its input goes to the next ingredient, unchanged.">
                        <Button size="sm" onclick={() => Recipe.toggle_apply_operation(index)} data-testid="IngredientHeader-skip">
                            <Icon name="skip-forward" />
                        </Button>
                    </Popover>
                    {#if !options.stop}
                        <Popover title="Stop the recipe here" value="The next ingredients are not run.">
                            <Button size="sm" onclick={() => Recipe.toggle_stop_at_operation(index)} data-testid="IngredientHeader-stop">
                                <Icon name="pause-fill" />
                            </Button>
                        </Popover>
                    {/if}
                </span>{/if}
            {:else}
                <Button size="sm" onclick={() => Recipe.toggle_apply_operation(index)} data-testid="IngredientHeader-skip">
                    <Icon name="play" />Use again
                </Button>
            {/if}
            {@render actions()}
        </span>
    {/if}
</div>

<style>
    .ingredient-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.5rem;
        min-height: 2.75rem;
        padding: 0.25rem 0.5rem 0.25rem 0.625rem;
    }

    @media (hover: hover) {
        .ingredient-header {
            cursor: move;
            user-select: none;
        }

        .ingredient-actions {
            cursor: auto;
        }
    }

    .ingredient-name {
        margin: 0;
        font-size: 0.875rem;
        font-weight: 600;
        line-height: 2rem;
        overflow-wrap: anywhere;
    }

    .ingredient-number {
        margin-right: 0.125rem;
        font-weight: 400;
        color: var(--color-secondary);
    }

    .drag {
        touch-action: none;     /* a finger on it drags the ingredient, elsewhere it scrolls */
        color: var(--color-secondary);
        cursor: move;
    }

    .ingredient-tag {
        padding: 0.125rem 0.5rem;
        border-radius: 99px;
        font-size: 0.75rem;
        color: var(--color-secondary);
        background-color: var(--color-hover);
    }

    .tag-busy {
        color: var(--color-warning);
        background-color: var(--color-warning-soft);
    }

    .tag-error {
        color: var(--color-error);
        background-color: var(--color-error-soft);
    }

    .ingredient-actions {
        display: flex;
        align-items: center;
        margin-left: auto;
    }

    .ingredient-end {
        position: relative;
        isolation: isolate;
    }

    .ingredient-remove {
        position: absolute;
        inset: 0;
        z-index: 1;     /* the transparent button of the menu would take the clicks */
        visibility: hidden;
    }

    /* not where the menu has the focus of the keyboard */
    .with-shift-everywhere, .with-shift:hover {
        .ingredient-end:not(:has(.ingredient-more :global(:focus-visible))) {
            .ingredient-remove {
                visibility: visible;
            }

            .ingredient-more {
                opacity: 0;
            }
        }
    }

    /* seen when the pointer (or the focus) is in the ingredient; always on touch screens */
    @media (hover: hover) {
        .ingredient-hover-actions {
            isolation: isolate;     /* showing them while the recipe scrolls costs less */
            opacity: 0;
        }

        :global(.ingredient:hover) .ingredient-hover-actions, :global(.ingredient:focus-within) .ingredient-hover-actions {
            opacity: 1;
        }
    }

    .ingredient-header-floating {
        display: inline-flex;
        min-height: 0;
        padding: 0.125rem 0.25rem 0.125rem 0.5rem;
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
        border-radius: var(--radius-field);
    }
</style>
