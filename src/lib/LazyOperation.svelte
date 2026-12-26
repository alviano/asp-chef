<script lang="ts">
    // The component of an operation, loaded when first needed (the logic of operations is loaded at startup).
    // The other props are given to the component; `options` is bound through.
    import {Recipe} from "$lib/recipe";
    import {Alert, Button} from "$lib/ui";

    let {operation, options = $bindable(), ...props} = $props();

    let loaded = $state.raw<{operation: string, component: any} | undefined>(undefined);
    let not_loaded = $state.raw<string | undefined>(undefined);  // the operation whose component cannot be loaded
    const Component = $derived(Recipe.operation_component(operation) ??
        (loaded?.operation === operation ? loaded.component : undefined));

    $effect(() => {
        const the_operation = operation;
        if (Recipe.operation_component(the_operation) === undefined) {
            Recipe.load_operation_component(the_operation).then(component => {
                loaded = {operation: the_operation, component};
            }, error => {
                console.warn(`Cannot load the component of ${the_operation}: ${error}`);
                not_loaded = the_operation;
            });
        }
    });
</script>

{#if Component}
    <!-- an interface that fails (e.g., the link misses some options) must not take down the page, with the whole recipe -->
    <svelte:boundary>    <!-- SvelteKit logs the error -->
        <Component {...props} bind:options />
        {#snippet failed(_error, reset)}
            <Alert color="danger" class="mb-0" data-testid="LazyOperation-failed">
                The interface of <strong>{operation}</strong> failed: some of its options may be missing or wrong.
                <br />
                <Button size="sm" onclick={reset}>Try again</Button>
                {#if Recipe.is_ingredient(props.id, props.index)}    <!-- not one of a nested recipe -->
                    <Button size="sm" color="danger" onclick={() => Recipe.remove_operation_with_undo(props.index)}>Remove ingredient</Button>
                {/if}
            </Alert>
        {/snippet}
    </svelte:boundary>
{:else if not_loaded === operation}
    <Alert color="danger" class="mb-0" data-testid="LazyOperation-error">
        Cannot load the interface of <strong>{operation}</strong>. Check your connection and reload the page
        (ASP Chef may have been updated since you opened it).
    </Alert>
{/if}
