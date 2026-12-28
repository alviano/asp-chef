<script>
    // Shown in the empty recipe panel on the first visit: it is not a dialog, and leaves when the user starts to work
    import {Button} from "$lib/ui";
    import {settings, ui} from "$lib/state.svelte";
    import logo from "$lib/images/logo.webp";
</script>

<section class="m-3 p-4 flex flex-wrap items-center justify-center gap-4 bg-base-100 border border-base-300 rounded-box" aria-label="Welcome" data-testid="Welcome">
    <img class="w-24 sm:w-44 h-auto" src={logo} alt="" width="176" height="183" />
    <div class="flex-1 basis-72">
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
    </div>
</section>
