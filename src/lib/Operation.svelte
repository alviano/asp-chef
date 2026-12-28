<script lang="ts">
    import {onDestroy, type Snippet, untrack} from "svelte";
    import {Button, Card, CardBody} from "$lib/ui";
    import IngredientHeader from "$lib/IngredientHeader.svelte";
    import {type DefaultExtraOptions, Recipe} from "$lib/recipe";
    import {show_added} from "$lib/selection.svelte";
    import ClingoWarnings from "$lib/ClingoWarnings.svelte";
    import ErrorPlaces from "$lib/ErrorPlaces.svelte";
    import {has_gap, show_errors, shown_errors} from "$lib/ingredient_errors.svelte";
    import Popover from "$lib/Popover.svelte";
    import QuietError from "$lib/QuietError.svelte";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";

    interface Props {
        default_extra_options: DefaultExtraOptions | Record<never, never>;
        id: string | undefined;
        operation: string;
        options?: any;
        index: number | undefined;
        add_to_recipe: boolean | undefined;
        keybinding: string | undefined;
        children?: Snippet;     // controls, hidden when the ingredient is readonly
        output?: Snippet;
        description?: Snippet;
    }

    let {
        default_extra_options,
        id,
        operation,
        options = {
            ...Recipe.common_default_options(),
            ...Recipe.get_defaults(default_extra_options),
        },
        index,
        add_to_recipe,
        keybinding,
        children,
        output,
        description,
    }: Props = $props();

    // runs once, with the initial values of the props, when the component is created (as in the legacy version)
    // svelte-ignore state_referenced_locally
    if (add_to_recipe) {
        Recipe.add_operation(operation, options, index).then(show_added);
    }

    // in the list of operations: the interceptor of the recipe tells where the operation goes
    function hover(name: string | undefined) {
        if (index === undefined) {
            ui.hovered_operation = name;
        }
    }

    // after an ingredient that stops the recipe
    const not_run = $derived(id !== undefined && ($recipe.slice(0, index).some(ingredient => ingredient.options.stop) || index > (ui.stopped_at ?? Infinity)));

    // while the recipe runs again, the errors are those of the last run
    $effect.pre(() => {
        if (id !== undefined) {
            const [error, warnings] = [ui.errors_at_index[index], ui.warnings_at_index[index] ?? []];
            const done = ui.outputs[index] !== undefined || not_run || !options.apply || ui.pause_baking;
            untrack(() => show_errors(id, error, warnings, done));
        }
    });
    onDestroy(() => {
        if (id !== undefined) {
            delete shown_errors[id];
        }
    });

    const shown = $derived(id === undefined ? undefined : shown_errors[id]);
    const small_bars = $derived(ui.show_ingredient_headers && !ui.readonly_ingredients);
    const quiet = $derived(small_bars && !!shown?.quiet);
</script>

{#if id !== undefined}
    <Card class={['ingredient', ui.show_ingredient_headers && !options.hide_header && 'ingredient-with-header',
                  (!options.apply || not_run) && 'ingredient-skipped',
                  shown?.error && 'ingredient-error']}
          data-testid="Operation">
        {#if ui.show_ingredient_headers && !options.hide_header}
            <IngredientHeader {operation} {index} {options} />
        {/if}
        {#if ui.show_ingredient_details && options.show}
            <CardBody class="ingredient-body" style="cursor: auto;">
                {#if !ui.readonly_ingredients && !options.readonly}
                    {@render children?.()}
                {/if}
                {#if output}
                    <div class="ingredient-output">{@render output()}</div>
                {/if}
                {#if quiet && !has_gap($recipe, index)}
                    <QuietError {shown} />
                {/if}
                {#if shown?.error && !quiet}
                    <div class="alert-danger p-3">
                        {#if small_bars}
                            <Button size="sm" outline class="float-end" title="Leave only a line below the ingredient"
                                    onclick={() => { shown.quiet = true; }}>Hide</Button>
                        {/if}
                        <h5 class="alert-heading">Errors</h5>
                        <div class="font-monospace" style="white-space: pre; overflow: auto;">{#each String(shown.error).split(/^(Hint: .*\n?)/m) as part, i (i)}{#if i % 2}<span class="error-hint">{part}</span>{:else}{part}{/if}{/each}</div>
                        <ErrorPlaces error={shown.error} {index} />
                        {#if ui.stopped_at === index || options.on_error === 'continue'}
                            <div class="mt-2 flex flex-wrap items-center gap-2" data-testid="Operation-on-error">
                                {ui.stopped_at === index ? 'The recipe stops here.' : 'The recipe goes on, without the models that failed.'}
                                {#if !ui.readonly_ingredients && !options.readonly}
                                    <Button size="sm" outline onclick={() => Recipe.toggle_continue_on_error(index)}>
                                        {ui.stopped_at === index ? 'Go on without the models that failed' : 'Stop here'}
                                    </Button>
                                {/if}
                            </div>
                        {/if}
                    </div>
                {/if}
                {#if shown?.warnings.length > 0 && !quiet && !ui.readonly_ingredients}
                    <ClingoWarnings warnings={shown.warnings} {index} />
                {/if}
            </CardBody>
        {/if}
    </Card>
{:else}
    <Popover block interactive placement="right" title="Add {operation} Operation" class="mw-70">
        {#snippet value()}
            <div>
                {#await Recipe.operation_doc(operation, true)}
                    <em>Loading documentation...</em>
                {:then doc}
                    {@html doc}
                {/await}
                {@render description?.()}
                {#if keybinding !== undefined}
                    <p>Keybinding: <code>{keybinding}</code></p>
                {/if}
            </div>
        {/snippet}
        <Button block outline class="operation-button" data-operation={operation}
                onmouseenter={() => hover(operation)} onmouseleave={() => hover(undefined)}
                onfocus={() => hover(operation)} onblur={() => hover(undefined)}
                onclick={() => Recipe.add_operation(operation, {...options}, index).then(show_added)}>
            {operation}
            {#if keybinding !== undefined}
                <code class="float-end" style="pointer-events: none;">[{keybinding}]</code>
            {/if}
        </Button>
    </Popover>
{/if}

<style>
    /* the lines above it are as they are (with marks under the columns); this one is a sentence */
    .error-hint {
        display: block;
        white-space: pre-wrap;
    }

    :global(.mw-70) {
        max-width: 70%!important;
    }
</style>
