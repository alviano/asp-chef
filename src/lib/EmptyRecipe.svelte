<script lang="ts">
    // Shown in the recipe panel while there are no ingredients, after the first visit (which has Welcome)
    import {resolve} from "$app/paths";
    import {ui} from "$lib/state.svelte";
    import {Button} from "$lib/ui";
    import logo from "$lib/images/logo.webp";
</script>

<section class="m-3 p-3 text-center" aria-label="How to start" data-testid="EmptyRecipe">
    <img class="block mx-auto mb-3" src={logo} alt="" width="176" height="183" />
    <h4>Don't know how to start?</h4>
    <p>The recipe is empty. Have a look at our tutorials and examples, or cook a small recipe step by step.</p>
    <div class="flex flex-wrap justify-center gap-2">
        <Button color="primary" class="no-underline" href="/s" target="_blank">Tutorials and examples</Button>
        {#if ui.recipe_input === ''}
            <Button outline onclick={() => { ui.tour = true; }}>Take the tour</Button>
        {:else}
            <!-- in a new tab: the tour replaces the input -->
            <Button outline class="no-underline" href="{resolve('/')}?tour" target="_blank">Take the tour</Button>
        {/if}
    </div>
</section>
