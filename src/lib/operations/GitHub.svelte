<script module>
    // the logic of the operation is in GitHub.logic.ts
    import * as logic from "./GitHub.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const GITHUB_DOMAIN = logic.GITHUB_DOMAIN;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, Icon} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";
    import {ui} from "$lib/state.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let readonly = $derived((options && options.readonly) || ui.readonly_ingredients);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    async function copy_to_clipboard(url) {
        await navigator.clipboard.writeText(url);
        Utils.snackbar("URL ready to be pasted!", {color: 'success'});
    }

    const fields = [
        {key: 'url', label: 'URL', main: true, wide: true, placeholder: `* | ${GITHUB_DOMAIN}...`, testid: 'GitHub-url'},
        {key: 'predicate', label: 'Predicate', help: "Wraps the content of the file, encoded", placeholder: 'predicate'},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    <div class="d-flex flex-wrap gap-1 px-4 pb-2">
        <Button size="sm" title="Copy to clipboard" onclick={() => copy_to_clipboard(options.url)}>
            <Icon name="clipboard-plus" />
        </Button>
        <Button size="sm" title="Reload" onclick={edit}>
            <Icon name="arrow-repeat" />
        </Button>
        <Button size="sm" href={options.url} target="_blank">Open in new tab</Button>
        <Button size="sm" href={GITHUB_DOMAIN} target="_blank">Visit GitHub</Button>
    </div>
    {#snippet output()}
        <div >
            {#if readonly && options.url}
                <Button block onclick={edit}>Reload {options.url}</Button>
            {/if}
        </div>
    {/snippet}
</Operation>
