<script>
    // Saves code of the user as new operations (@config/Register Javascript, @config/Register Python)
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding,
        operation,
        default_extra_options,
        language
    } = $props();

    let input = [];
    let busy = $state(false);      // Python takes a few seconds to start

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    let found = false;

    async function register_url(url) {
        found = true;
        try {
            url = Utils.public_url(url);
        } catch { /* empty */ }

        const operation = await Recipe.new_remote_code_operation(language, options.prefix, url);
        Utils.snackbar("Registered " + operation, {color: 'success'});
    }

    async function register() {
        busy = true;
        found = false;
        try {
            await register_all();
            if (!found && options.prefix) {
                Recipe.set_errors_at_index(index, `Nothing to register: no address in URL(s), and no atoms of ${options.url} or ${options.local} in input`);
            }
        } finally {
            busy = false;
        }
    }

    async function register_all() {
        if (!options.prefix) {
            Recipe.set_errors_at_index(index, "Error: " + "Missing prefix")
            return;
        }
        if (options.url && /^https?:\/\//.test(options.url)) {
            try {
                await register_url(options.url);
            } catch (error) {
                Recipe.set_errors_at_index(index, "Error: " + error);
            }
        }

        try {
            for (const part of input) {
                for (const atom of part) {
                    if (atom.predicate === options.local) {
                        await register_url('data:text/plain;base64,' + atom.terms[0].string);
                    } else if (atom.predicate === options.url) {
                        const urls = Base64.decode(atom.terms[0].string).split('\n').map(url => url.trim()).filter(url => url);
                        for (const url of urls) {
                            await register_url(url);
                        }
                    }
                }
            }
        } catch (error) {
            Recipe.set_errors_at_index(index, "Error: " + error);
        }
    }

    onMount(() => {
        Recipe.show_in_view(id, (the_input) => {
            input = the_input;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 7em;">{language === "Python" ? "&py-" : "&js-"}</InputGroupText>
        <Input type="text"
               bind:value={options.prefix}
               placeholder="prefix"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">URL(s)</InputGroupText>
        <Input type="text"
               bind:value={options.url}
               placeholder="predicate or https://..."
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Local</InputGroupText>
        <Input type="text"
               bind:value={options.local}
               placeholder="predicate"
               oninput={edit}
        />
    </InputGroup>
    {#snippet output()}
        <div >
            <Button block disabled={busy} onclick={register}>{busy ? "Registering..." : "Register"}</Button>
        </div>
    {/snippet}
</Operation>
