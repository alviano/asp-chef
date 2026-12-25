<script lang="ts">
    // What clingo says of a program that it could run: one line, which opens. Less visible than an error.
    import type {ClingoFailure} from "$lib/core/clingo_errors";
    import ErrorPlaces from "$lib/ErrorPlaces.svelte";

    let {warnings, index}: {warnings: ClingoFailure[], index: number} = $props();

    const SHOWN = 10;
    // the line with the problem, after the position and the text there
    const summary = $derived(warnings[0].message.split('\n').find(line => line.startsWith('info: '))?.slice(6) ?? 'open to read it');
</script>

<details class="clingo-warnings" data-testid="ClingoWarnings">
    <summary>{warnings.length === 1 ? 'Warning' : `${warnings.length} warnings, the first`}: {summary}</summary>
    {#each warnings.slice(0, SHOWN) as warning (warning.message)}
        <pre>{warning.message.replace(/^info: /m, '')}</pre>
        <ErrorPlaces error={warning} {index} />
    {/each}
    {#if warnings.length > SHOWN}<p>And {warnings.length - SHOWN} more.</p>{/if}
</details>

<style>
    .clingo-warnings {
        margin: 0.25rem 1rem 0.5rem;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    summary {
        cursor: pointer;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    pre {
        margin: 0.5rem 0 0;
        padding: 0;
        border: none;
        background: none;
        font-size: 0.8125rem;
        white-space: pre-wrap;
    }
</style>
