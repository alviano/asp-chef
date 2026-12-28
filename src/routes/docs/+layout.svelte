<script>
    import ReadingPage from "$lib/ReadingPage.svelte";

    let { children } = $props();
</script>

<ReadingPage title="Documentation">
    {@render children?.()}
</ReadingPage>
