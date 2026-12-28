<script module>
    // the logic of the operation is in OpenURLs.logic.ts
    import * as logic from "./OpenURLs.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Base64} from "js-base64";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    const urls = $state([]);

    // addresses of pages that would have the rights of this one, as to read the saved keys: they come from the code of a recipe
    function of_this_page(url) {
        return ['blob:', 'filesystem:', 'javascript:'].includes(URL.parse(url, location.href)?.protocol);
    }

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        Recipe.show_in_view(id, (the_input) => {
            urls.length = 0;
            the_input.forEach(part => {
                part.forEach(atom => {
                    if (atom.predicate === options.predicate) {
                        const url = Base64.decode(atom.terms[0].string);
                        if (!of_this_page(url)) {
                            urls.push(url);
                        }
                    }
                });
            });
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 7em;">Predicate</InputGroupText>
        <Input type="text"
               bind:value={options.predicate}
               placeholder="__url__"
               oninput={edit}
        />
    </InputGroup>
    {#snippet output()}
        <div >
            {#each urls as url, item_index (item_index)}
                <Button block href={url} target="_blank">
                    Open {url.substring(0, 50) + (url.length > 50 ? '...' : '')}
                </Button>
            {/each}
        </div>
    {/snippet}
</Operation>
