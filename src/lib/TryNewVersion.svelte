<script>
    // Shown in the empty recipe panel, from the second visit, until it is answered (the button in the title bar stays)
    import {Button} from "$lib/ui";
    import {consts} from "$lib/consts";
    import {settings} from "$lib/state.svelte";

    const answered = () => { settings.new_version = 'done'; };
</script>

<section class="m-3 p-3 bg-base-100" aria-label="Version 2" data-testid="TryNewVersion">
    <h4>Try ASP Chef 2</h4>
    <p>
        Fewer buttons, the models of each step in sight, and pages to share with your readers.
        It is a preview: your recipes stay here, and their links do not change.
    </p>
    <Button color="primary" href={consts.NEW_VERSION} target="_blank" onclick={answered}>Try version 2</Button>
    <Button outline onclick={answered}>Not now</Button>
</section>
