<script>
    // Shown in the empty recipe panel on the first visit: it is not a dialog, and leaves when the user starts to work
    import {Button} from "$lib/ui";
    import {settings, ui} from "$lib/state.svelte";
</script>

<section class="m-3 p-3 bg-base-100" aria-label="Welcome" data-testid="Welcome">
    <h4>Welcome to ASP Chef!</h4>
    <p>
        Here you cook with Answer Set Programming: put some facts in the input, combine operations in a recipe,
        and taste the output. Nothing to install: it runs in your browser.
    </p>
    <p>Is this your first time in the kitchen? In one minute, we cook a small recipe together.</p>
    <div class="flex flex-wrap gap-2">
        <Button color="primary" onclick={() => { ui.tour = true; }}>Take the tour</Button>
        <Button class="no-underline" href="/s" target="_blank" outline>Browse the examples</Button>
        <Button outline onclick={() => { settings.tour = 'done'; }}>No, thanks</Button>
    </div>
</section>
