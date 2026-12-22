<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";
    import {consts} from "$lib/consts";

    const operation = "List npm";
    export const default_extra_options = {
        predicate: Option('__base64__', "Predicate to wrap each fetched npm file path in", "predicate_name"),
        url: Option('', "URL of the npm package on jsDelivr to list files from", "string"),
        filter: Option('', "Regex filter for the file paths", "string"),
    };

    const CDN_JSDELIVER_DOMAIN = consts.CDN_JSDELIVER_DOMAIN;

    Recipe.register_operation_type(operation, async (input, options, index) => {
        if (options.url === '') {
            return input;
        } else  if (!options.url.startsWith(`${CDN_JSDELIVER_DOMAIN}/`)) {
            Recipe.set_errors_at_index(index, `Error: invalid URL, must point to ${CDN_JSDELIVER_DOMAIN}. Forward input.`);
            return input;
        }

        let res = input;
        try {
            const response = await fetch(options.url, {
                cache: Utils.browser_cache_policy,
            });
            const text = await response.text();
            const files = text.split('\n')
                .map(line => line.trim())
                .filter(line => line.startsWith('<a rel="nofollow" href="'))
                .map(line => CDN_JSDELIVER_DOMAIN + line.substring(24).split('">')[0])
                .filter(url => url.match(new RegExp(options.filter, 'i')));
            const encoded_content = files.map(file => `${options.predicate}("${Base64.encode(file)}")`);
            const atoms = Utils.parse_atoms(encoded_content);
            res = res.map(part => [...part, ...atoms]);
        } catch (error) {
            Recipe.set_errors_at_index(index, error, res);
        }
        return res;
    });
</script>

<script>
    import {Button, Icon, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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

    let the_package = $state.raw('');
    let version = $state.raw('');
    let directory = $state.raw('');

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    async function copy_to_clipboard(url) {
        await navigator.clipboard.writeText(url);
        Utils.snackbar("URL ready to be pasted!");
    }

    function make_url(the_package, version, directory) {
        return `${CDN_JSDELIVER_DOMAIN}/npm/${the_package}${version ? '@' + version : ''}/${directory ? directory + '/' : ''}`;
    }

    function use_url() {
        options.url = make_url(the_package, version, directory);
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
               bind:value={directory}
               placeholder="directory"
        />
        <InputGroupText>/</InputGroupText>
        <Button onclick={use_url} disabled={!the_package}>
            Use
        </Button>
        <Button href={the_package ? make_url(the_package, version, directory) : ''} target="_blank" disabled={!the_package}>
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
