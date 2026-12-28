<script lang="ts">
    // What can be done to many selected ingredients, from `first` to `last` (see SelectionKeys.svelte).
    import {all_skipped, is_ingredient} from "$lib/selected";
    import {hidden_among} from "$lib/selection.svelte";
    import {COPY, PASTE} from "$lib/shortcut";
    import {recipe} from "$lib/stores";
    import {Button, Icon} from "$lib/ui";

    interface Props {
        first: number;
        last: number;
        ongroup: () => void;
        onskip: () => void;
        onduplicate: () => void;
        oncopy: () => void;
        onremove: () => void;
    }

    let {first, last, ongroup, onskip, onduplicate, oncopy, onremove}: Props = $props();

    const how_many = $derived($recipe.slice(first, last + 1).filter(is_ingredient).length);     // not the line of new ingredients
    const use_again = $derived(all_skipped($recipe, first, last));

    let hidden = $state(0);
    $effect(() => {     // when the page is up to date
        void $recipe;
        hidden = hidden_among(first, last);
    });
</script>

<!-- a click does not take the focus: the keys still work -->
<div class="selection-bar d-print-none" role="toolbar" tabindex="-1" aria-label="Selected ingredients" data-testid="SelectionBar" onmousedown={(event) => event.preventDefault()}>
    <span class="how-many">{how_many} selected{hidden > 0 ? ` (${hidden} hidden)` : ''}</span>
    <Button size="sm" title="Put them in one ingredient Recipe" onclick={ongroup}><Icon name="box-arrow-in-down" /> Group into a Recipe</Button>
    <Button size="sm" title="X" onclick={onskip}><Icon name={use_again ? 'play' : 'skip-forward'} /> {use_again ? 'Use again' : 'Skip'}</Button>
    <Button size="sm" title="Add copies below them" onclick={onduplicate}><Icon name="copy" /> Duplicate</Button>
    <Button size="sm" title="{COPY}: {PASTE} adds them, also to another recipe" onclick={oncopy}><Icon name="clipboard-plus" /> Copy</Button>
    <Button size="sm" title="Shift+Backspace" onclick={onremove}><Icon name="trash" /> Remove</Button>
</div>

<style>
    .selection-bar {
        position: fixed;
        z-index: 1041;
        inset-inline: 0;
        bottom: 1.25rem;
        width: fit-content;
        max-width: calc(100vw - 2rem);
        margin-inline: auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.5rem;
        padding: 0.5rem 0.5rem 0.5rem 1rem;
        border: 1px solid var(--color-base-300);
        border-radius: 0.5rem;
        font-size: 0.875rem;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
        box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 25%);
    }

    .how-many {
        margin-right: 0.5rem;
        font-weight: 600;
        white-space: nowrap;
    }

    /* the other notices are at the bottom, and stay */
    :global(body:has(.registered-updates, .updated-notice, .privacy-notice)) .selection-bar {
        top: 4.5rem;
        bottom: auto;
    }

    /* the selected ingredients are not under it */
    :global(body:has(.selection-bar) #recipe_panel_column) {
        scroll-padding-bottom: 4.5rem;
    }
</style>
