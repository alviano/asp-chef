<script lang="ts">
    // Registered operations (JavaScript, Python) and recipes that changed: nothing changes until the user accepts (see registered.svelte.ts)
    import {updated} from "$app/state";
    import {is_phone} from "$lib/phone.svelte";
    import {accept, changes_url, check_with_token, is_recipe, keep, registered, type RegisteredUpdate, skip} from "$lib/registered.svelte";
    import {Button} from "$lib/ui";
    import {Utils} from "$lib/utils";

    let hidden = $state(false);
    let busy = $state(false);

    async function run(update: RegisteredUpdate, action: () => Promise<string>) {
        busy = true;
        try {
            Utils.snackbar(await action(), {color: 'success'});
        } catch (error) {
            Utils.snackbar(`${update.operation}: ${error?.message ?? error}. The saved version is still used.`, {color: 'error'});
        } finally {
            busy = false;
        }
    }

    const accept_update = (update: RegisteredUpdate) => run(update, async () => {
        const operation = await accept(update);
        return operation === update.operation ? `Updated ${operation}` : `Updated ${update.operation}: its name is now ${operation}`;
    });
    const check = (update: RegisteredUpdate) => run(update, async () =>
        `${update.operation} ${await check_with_token(update) ? 'has an update' : 'has no updates'}`);
</script>

<!-- always there, as screen readers announce what is added to it -->
<div role="status">
    {#if registered.updates.length > 0 && !hidden}
        <div class={['registered-updates d-print-none', is_phone() && 'above-phone-bar', updated.current && 'above-notice']} data-testid="RegisteredUpdates">
            <button type="button" class="close" aria-label="Ask me again the next time" title="Ask me again the next time" onclick={() => { hidden = true; }}>&times;</button>
            {#each registered.updates as update (update.operation)}
                <div class="update">
                    {#if update.code !== undefined}
                        <div>
                            <strong>{update.operation} has an update.</strong><br />
                            The version you have is used until you accept
                            (<a href={changes_url(update.url)} target="_blank" rel="noreferrer">{is_recipe(update) ? 'open the new one' : 'see what changed'}</a>).
                        </div>
                        <div class="actions">
                            <Button size="sm" outline disabled={busy} onclick={() => keep(update)} title="Never check again: register the operation again to change your mind">Keep this version</Button>
                            <Button size="sm" outline disabled={busy} onclick={() => skip(update)} title="Ask me again only if the file changes again">Skip this one</Button>
                            <Button size="sm" color="primary" disabled={busy} onclick={() => accept_update(update)}>Update</Button>
                        </div>
                    {:else}
                        <div>
                            <strong>Cannot check {update.operation} for updates.</strong><br />
                            Its file may be private. Your token of GitHub can be used to read it, now and at the next checks.
                        </div>
                        <div class="actions">
                            <Button size="sm" outline disabled={busy} onclick={() => keep(update)} title="Never check again: register the operation again to change your mind">Keep this version</Button>
                            <Button size="sm" color="primary" disabled={busy} onclick={() => check(update)}>Check with my token</Button>
                        </div>
                    {/if}
                </div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .registered-updates {
        position: fixed;
        z-index: 1040;
        left: 1rem;
        bottom: 1rem;
        width: 25rem;
        max-width: calc(100vw - 2rem);
        max-height: 50vh;
        overflow-y: auto;
        padding: 1rem;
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

    /* UpdatedNotice is below */
    .above-notice {
        bottom: 10rem;
    }

    .above-phone-bar.above-notice {
        bottom: 13.5rem;
    }

    .update {
        display: grid;
        gap: 0.75rem;
    }

    .update:first-of-type > :first-child {
        padding-right: 1.5rem;      /* the button to close */
    }

    .update + .update {
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid var(--color-base-300);
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
    }

    .close {
        position: absolute;
        top: 0.5rem;
        right: 0.75rem;
        padding: 0 0.25rem;
        font-size: 1.25rem;
        line-height: 1.5;
        cursor: pointer;
    }

    a {
        text-decoration: underline;
    }
</style>
