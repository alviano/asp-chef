<script lang="ts">
    // In the top bar, always in the same place.
    import UndoButton from "$lib/UndoButton.svelte";
</script>

<span class="d-inline-flex" role="group" aria-label="Changes of the recipe"><UndoButton /><UndoButton redo /></span>
