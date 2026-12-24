<script module>
    // the logic of the operation is in ListGitHub.logic.ts
    import * as logic from "./ListGitHub.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const GITHUB_DOMAIN = logic.GITHUB_DOMAIN;
</script>

<script>
    import {consts} from "$lib/consts";
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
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
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 7em;">Predicate</InputGroupText>
        <Input type="text"
               bind:value={options.predicate}
               placeholder="predicate"
               oninput={edit}
        />
        <Button href={consts.GITHUB_DOMAIN} target="_blank">
            Visit GitHub
        </Button>
    </InputGroup>
    <InputGroup>
        <Input type="text"
               bind:value={options.url}
               placeholder="* | {GITHUB_DOMAIN}..."
               oninput={edit}
               data-testid="ListGitHub-url"
        />
        <Button size="sm" title="Copy to clipboard" onclick={() => copy_to_clipboard(options.url)}>
            <Icon name="clipboard-plus" />
        </Button>
        <Button href={options.url} target="_blank">
            Open in new tab
        </Button>
        <Button size="sm" title="Reload" onclick={edit}>
            <Icon name="arrow-repeat" />
        </Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Filter</InputGroupText>
        <Input type="text"
               bind:value={options.filter}
               placeholder="filter"
               oninput={edit}
        />
    </InputGroup>
    {#snippet output()}
        <div >
            {#if readonly && options.url}
                <Button block onclick={edit}>Reload {options.url}</Button>
            {/if}
        </div>
    {/snippet}
</Operation>
