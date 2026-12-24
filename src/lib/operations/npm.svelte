<script module>
    // the logic of the operation is in npm.logic.ts
    import * as logic from "./npm.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const CDN_JSDELIVER_DOMAIN = logic.CDN_JSDELIVER_DOMAIN;
</script>

<script>
    import {Button, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";
    import {ui} from "$lib/state.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let readonly = $derived((options && options.readonly) || ui.readonly_ingredients);

    let the_package = $state.raw('');
    let version = $state.raw('');
    let file = $state.raw('');

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    async function copy_to_clipboard(url) {
        await navigator.clipboard.writeText(url);
        Utils.snackbar("URL ready to be pasted!", {color: 'success'});
    }

    function make_url(the_package, version, file) {
        return `${CDN_JSDELIVER_DOMAIN}/npm/${the_package}${version ? '@' + version : ''}/${file}`;
    }

    function use_url() {
        options.url = make_url(the_package, version, file);
        edit();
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
        <Button href={consts.NPM_DOMAIN} target="_blank">
            Visit npm
        </Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Make URL</InputGroupText>
        <Input type="text"
               bind:value={the_package}
               placeholder="package"
        />
        <InputGroupText>@</InputGroupText>
        <Input type="text"
               bind:value={version}
               placeholder="version"
        />
        <InputGroupText>/</InputGroupText>
        <Input type="text"
               bind:value={file}
               placeholder="file"
        />
        <Button onclick={use_url} disabled={!the_package || !file}>
            Use
        </Button>
        <Button href={the_package ? make_url(the_package, version, file) : ''} target="_blank" disabled={!the_package}>
            Open
        </Button>
    </InputGroup>
    <InputGroup>
        <Input type="text"
               bind:value={options.url}
               placeholder="{CDN_JSDELIVER_DOMAIN}..."
               oninput={edit}
               data-testid="npm-url"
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
    {#snippet output()}
        <div >
            {#if readonly && options.url}
                <Button block onclick={edit}>Reload {options.url}</Button>
            {/if}
        </div>
    {/snippet}
</Operation>
