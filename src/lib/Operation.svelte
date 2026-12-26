<script lang="ts">
    import type {Snippet} from "svelte";
    import {Button, Card, CardBody} from "$lib/ui";
    import IngredientHeader from "$lib/IngredientHeader.svelte";
    import {type DefaultExtraOptions, Recipe} from "$lib/recipe";
    import Popover from "$lib/Popover.svelte";
    import {ui} from "$lib/state.svelte";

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
        Recipe.add_operation(operation, options, index);
    }
</script>

{#if id !== undefined}
    <Card style="{ui.show_ingredient_headers && !options.hide_header ? 'border-top: 3px solid black;' : 'border: 0px;'} {options.stop ? 'border-bottom: 3px solid red;' : ''} {options.apply ? '' : 'border-left: 3px dashed #bb480b; border-right: 3px dashed #bb480b;'}"
          data-testid="Operation">
        {#if ui.show_ingredient_headers && !options.hide_header}
            <IngredientHeader {id} {operation} {index} {options} />
        {/if}
        {#if ui.show_ingredient_details && options.show}
            <CardBody class="p-0" style="cursor: auto;">
                {#if !ui.readonly_ingredients && !options.readonly}
                    {@render children?.()}
                {/if}
                {@render output?.()}
                {#if ui.errors_at_index[index]}
                    <div class="alert-danger p-3" style="color: white">
                        <h5 class="alert-heading">Errors</h5>
                        <div class="font-monospace" style="white-space: pre; overflow: auto;">{ui.errors_at_index[index]}</div>
                    </div>
                {/if}
            </CardBody>
        {/if}
    </Card>
{:else}
    <Popover block placement="right" title="Add {operation} Operation" class="mw-70">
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
        <Button block outline class="justify-start" style="border-radius: 0; text-align: left; text-transform: revert;"
                onclick={() => Recipe.add_operation(operation, {...options}, index)}>
            {operation}
            {#if keybinding !== undefined}
                <code class="float-end" style="pointer-events: none;">[{keybinding}]</code>
            {/if}
        </Button>
    </Popover>
{/if}

<style>
    :global(.mw-70) {
        max-width: 70%!important;
    }
</style>
