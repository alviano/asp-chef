<script>
    // Shown once in the empty recipe panel, to who used ASP Chef before version 2 (as Welcome in the first visit)
    import {Button} from "$lib/ui";
    import {settings, ui} from "$lib/state.svelte";
</script>

<section class="m-3 p-3 bg-base-100" aria-label="New version" data-testid="NewVersion">
    <h4>ASP Chef has a new kitchen</h4>
    <p>Your recipes and links work as before, but some tools have moved.</p>
    <Button color="primary" onclick={() => { ui.whats_new = true; }}>See what's new</Button>
    <Button outline onclick={() => { settings.news = '2'; }}>Not now</Button>
</section>
