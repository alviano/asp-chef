<script lang="ts">
    // A newer version of the app is online: the page, open since before, offers to reload. It never reloads by itself.
    // SvelteKit looks for it every hour and when the user is back to the page (`version` in sveltekit.options.js), but not
    // in development.
    import {updated} from "$app/state";
    import {is_phone} from "$lib/phone.svelte";
    import {Button} from "$lib/ui";

    let {reload}: {reload: () => void} = $props();

    const LATER = 24 * 60 * 60 * 1000;
    let hidden = $state(false);
    let timeout: ReturnType<typeof setTimeout> | undefined;

    function later() {
        hidden = true;
        timeout = setTimeout(() => { hidden = false; }, LATER);
    }

    $effect(() => () => clearTimeout(timeout));
</script>

<!-- always there, as screen readers announce what is added to it -->
<div role="status">
    {#if updated.current && !hidden}
        <div class={['updated-notice d-print-none', is_phone() && 'above-phone-bar']} data-testid="UpdatedNotice">
            <div>
                <strong>A new version of ASP Chef is available.</strong><br />
                Reload to use it: your recipe and input are kept.
            </div>
            <div class="flex gap-2 justify-end">
                <Button size="sm" outline onclick={later}>Later</Button>
                <Button size="sm" color="primary" onclick={reload}>Reload</Button>
            </div>
        </div>
    {/if}
</div>

<style>
    .updated-notice {
        position: fixed;
        z-index: 1040;
        left: 1rem;
        bottom: 1rem;
        display: grid;
        gap: 0.75rem;
        width: 22rem;
        max-width: calc(100vw - 2rem);
        padding: 1rem;
        border: 1px solid var(--color-base-300);
        border-radius: 0.5rem;
        font-size: 0.875rem;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
        box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 25%);
    }

    .above-phone-bar {
        bottom: 4.5rem;
    }
</style>
