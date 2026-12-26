<script lang="ts">
    // After removing an ingredient: it can be put back, for some seconds.
    import {Recipe} from "$lib/recipe";
    import {is_phone} from "$lib/phone.svelte";
    import {forget_removed, removed} from "$lib/removed.svelte";
    import {Button} from "$lib/ui";

    const SECONDS = 10;
    const last = $derived(removed.list.at(-1));
    let in_use = $state(false);     // the pointer or the focus is on it: it stays

    $effect(() => {
        if (last === undefined) {
            in_use = false;
        } else if (!in_use) {
            const timeout = setTimeout(forget_removed, SECONDS * 1000);
            return () => clearTimeout(timeout);
        }
    });
</script>

<!-- always there, as screen readers announce what is added to it -->
<div role="status">
    {#if last}
        <div class={['removed-notice d-print-none', is_phone() && 'above-phone-bar']} data-testid="RemovedNotice" role="presentation"
             onpointerenter={() => { in_use = true; }} onpointerleave={() => { in_use = false; }}
             onfocusin={() => { in_use = true; }} onfocusout={() => { in_use = false; }}>
            <span>Removed #{last.index + 1}. {last.ingredient.operation}</span>
            <Button size="sm" outline onclick={() => Recipe.undo_remove_operation()}>Undo</Button>
        </div>
    {/if}
</div>

<style>
    .removed-notice {
        position: fixed;
        z-index: 1041;
        left: 50%;
        bottom: 1rem;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 1rem;
        max-width: calc(100vw - 2rem);
        padding: 0.5rem 0.5rem 0.5rem 1rem;
        border: 1px solid var(--color-base-300);
        border-radius: 0.5rem;
        font-size: 0.875rem;
        overflow-wrap: anywhere;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
        box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 25%);
    }

    .above-phone-bar {
        bottom: 4.5rem;
    }
</style>
