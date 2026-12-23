<script lang="ts">
    // The component of an operation, loaded when first needed (the logic of operations is loaded at startup).
    // The other props are given to the component; `options` is bound through.
    import {Recipe} from "$lib/recipe";
    import {Alert} from "$lib/ui";

    let {operation, options = $bindable(), ...props} = $props();

    let loaded = $state.raw<{operation: string, component: any} | undefined>(undefined);
    let failed = $state.raw<string | undefined>(undefined);  // the operation whose component cannot be loaded
    const Component = $derived(Recipe.operation_component(operation) ??
        (loaded?.operation === operation ? loaded.component : undefined));

    $effect(() => {
        const the_operation = operation;
        if (Recipe.operation_component(the_operation) === undefined) {
            Recipe.load_operation_component(the_operation).then(component => {
                loaded = {operation: the_operation, component};
            }, error => {
                console.warn(`Cannot load the component of ${the_operation}: ${error}`);
                failed = the_operation;
            });
        }
    });
</script>

{#if Component}
    <Component {...props} bind:options />
{:else if failed === operation}
    <Alert color="danger" class="mb-0" data-testid="LazyOperation-error">
        Cannot load the interface of <strong>{operation}</strong>. Check your connection and reload the page
        (ASP Chef may have been updated since you opened it).
    </Alert>
{/if}
