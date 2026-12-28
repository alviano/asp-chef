<script>
    import ReadingPage from "$lib/ReadingPage.svelte";

    let { children } = $props();
</script>

<ReadingPage title="Privacy policy">
    {@render children?.()}
</ReadingPage>
