<script lang="ts">
    // The keys to undo, and how long the message on what was done lasts: after removing ingredients, or after an undo.
    // The message is in the top bar (TopBar.svelte) or, on a phone, here.
    import {Recipe} from "$lib/recipe";
    import {recipe_history, undo_is_for_recipe, watch_field} from "$lib/history.svelte";
    import {is_phone} from "$lib/phone.svelte";
    import {REDO, UNDO, undo_or_redo} from "$lib/shortcut";
    import {ui} from "$lib/state.svelte";
    import {Button, Icon} from "$lib/ui";

    const SECONDS = 10;
    let in_use = $state(false);     // the pointer or the focus is on it: it stays

    $effect(() => {
        void recipe_history.undo;      // the same text can be another change
        if (recipe_history.notice === undefined) {
            in_use = false;
        } else if (!in_use) {
            const timeout = setTimeout(() => { recipe_history.notice = undefined; }, SECONDS * 1000);
            return () => clearTimeout(timeout);
        }
    });

    function onkeydown(event: KeyboardEvent) {
        const what = undo_or_redo(event);
        if (what && !event.defaultPrevented && undo_is_for_recipe()) {
            event.preventDefault();
            Recipe.undo(what === 'redo');
        }
    }
</script>

<!-- capture: before the change that they make -->
<svelte:window {onkeydown} onkeydowncapture={watch_field} onpointerdowncapture={watch_field} onclickcapture={watch_field}
               onfocusincapture={watch_field} onfocusoutcapture={watch_field} oninputcapture={watch_field} onchangecapture={watch_field} />

<!-- the top bar has the buttons and the message, but on a phone; always there, as screen readers announce what is added to it -->
{#if is_phone()}
<div role="status">
    {#if recipe_history.notice && !ui.readonly_ingredients}
        <div class="undo-notice d-print-none" data-testid="UndoNotice" role="presentation"
             onpointerenter={() => { in_use = true; }} onpointerleave={() => { in_use = false; }}
             onfocusin={() => { in_use = true; }} onfocusout={() => { in_use = false; }}>
            <span>{recipe_history.notice}</span>
            <span class="undo-buttons">
                {#if recipe_history.undo.length > 0}
                    <Button size="sm" outline title={UNDO} onclick={() => Recipe.undo()}>Undo</Button>
                {/if}
                {#if recipe_history.redo.length > 0}
                    <Button size="sm" outline title={REDO} onclick={() => Recipe.undo(true)}>Redo</Button>
                {/if}
                <Button size="sm" aria-label="Close" onclick={() => { recipe_history.notice = undefined; }}><Icon name="x-lg" /></Button>
            </span>
        </div>
    {/if}
</div>
{/if}

<style>
    .undo-notice {
        position: fixed;
        z-index: 1041;
        inset-inline: 0;
        width: fit-content;     /* all the room, if it is needed */
        margin-inline: auto;
        bottom: 4.5rem;     /* above the bar with the parts of the recipe */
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

    .undo-buttons {
        display: flex;
        gap: 0.5rem;
    }

    /* the other notices are at the bottom, and stay */
    :global(body:has(.registered-updates, .updated-notice, .privacy-notice)) .undo-notice {
        top: 4.5rem;
        bottom: auto;
    }
</style>
