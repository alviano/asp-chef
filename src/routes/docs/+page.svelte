<script>
    import {Recipe} from "$lib/recipe";
    import {Input} from "$lib/ui";
    import {onMount, tick, untrack} from "svelte";
    import {Utils} from "$lib/utils";

    let filter = $state("");

    let output_div = $state();
    let operations = $state(null);
    let docs = $state([]);

    async function load(filter) {
        if (!output_div) {
            return;
        }
        await Recipe.load_operation_components();
        const the_operations = Recipe.operations(filter);
        docs = await Promise.all(the_operations.map(operation => Recipe.operation_doc(operation)));
        operations = the_operations;
        await tick();
        Array.from(output_div.getElementsByTagName('pre')).forEach(Utils.add_copy_button);
    }

    onMount(async () => {
        filter = decodeURIComponent(location.hash.slice(1));     // the link in the help of an ingredient
        await load(filter);
    });
    $effect.pre(() => {
        const the_filter = filter;
        untrack(() => load(the_filter));
    });
</script>

<div class="search d-print-none">
    <Input type="search"
           id="doc-search"
           bind:value={filter}
           placeholder="Filter operations..."
           autocomplete="off"
           autofocus
    />
</div>

<div bind:this={output_div}>
    {#if operations === null}
        <em>Loading operations...</em>
    {:else}
        {#each operations as operation, index (operation)}
            <div class="mb-2">
                <h2>{operation}</h2>
                {@html docs[index]}
            </div>
            <hr />
        {/each}
    {/if}
</div>

<style>
    /* it stays while the page scrolls */
    .search {
        position: sticky;
        top: 0;
        z-index: 1;
        padding: 0.5rem 0;
        background-color: var(--color-base-100);
    }
</style>
