<script lang="ts">
    // The error (or the warning) of an ingredient that the user is writing, in one line: a click shows all of it.
    import {type Shown, summary_of} from "$lib/ingredient_errors.svelte";

    let {shown}: {shown: Shown} = $props();

    const summary = $derived(shown.error ? summary_of(shown.error) : `Warning: ${summary_of(shown.warnings[0])}`);
</script>

<!-- the pointer does not take the focus from the editor -->
<button type="button" class={['quiet-error', {'quiet-warning': !shown.error, old: shown.old}]} title="Show all of it" data-testid="QuietError"
        onmousedown={(event) => event.preventDefault()} onclick={() => { shown.quiet = false; }}>{summary}</button>

<style>
    .quiet-error {
        display: block;
        min-width: 0;
        max-width: 100%;
        padding: 0 0.625rem;
        border-radius: 99px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.75rem;
        line-height: 1.375rem;
        color: var(--color-error);
        cursor: pointer;
    }

    .quiet-error:hover {
        background-color: var(--color-error-soft);
    }

    .quiet-warning {
        color: var(--color-secondary);
    }

    .quiet-warning:hover {
        background-color: var(--color-base-300);
    }

    /* only if the new result takes long: usually it is there at once */
    .old {
        opacity: 0.5;
        transition: opacity 0.3s 1s;
    }
</style>
