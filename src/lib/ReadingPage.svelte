<script lang="ts">
    // A page to read (documentation, privacy policy): the logo, that goes to the app, and lines of a comfortable width
    import type {Snippet} from "svelte";
    import {resolve} from "$app/paths";
    import logo_mark from "$lib/images/logo-mark.webp";

    let {title, children}: {title: string, children?: Snippet} = $props();
</script>

<svelte:head>
    <title>{title} - ASP Chef</title>
</svelte:head>

<div class="reading-page">
    <header class="d-print-none">
        <a href={resolve('/')}><img src={logo_mark} alt="" width="32" height="32" /><span>ASP Chef</span></a>
        <span class="page-title">{title}</span>
    </header>
    <main>{@render children?.()}</main>
</div>

<style>
    .reading-page {
        height: 100vh;
        height: 100dvh;
        overflow-y: auto;
        background-color: var(--color-base-100);
    }

    header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-height: 3.25rem;
        padding: 0.375rem 1rem;
        border-bottom: 1px solid var(--color-base-300);
    }

    a {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-family: 'Rock Salt', cursive;
        font-size: 1.125rem;
        line-height: 2rem;
        color: var(--color-base-content);
        text-decoration: none;
    }

    .page-title {
        font-size: 0.875rem;
        font-weight: 600;
    }

    main {
        max-width: 52rem;
        margin: 0 auto;
        padding: 1rem 1rem 4rem;
        overflow-wrap: break-word;
    }

    main :global(table) {
        margin-bottom: 1rem;
        font-size: 0.9375rem;
    }

    main :global(:is(th, td)) {
        padding: 0.375rem 0.75rem 0.375rem 0;
        border-bottom: 1px solid var(--color-base-300);
        text-align: left;
        vertical-align: top;
    }

    @media print {
        .reading-page {
            height: auto;
            overflow: visible;
        }
    }
</style>
