<script module>
    // the logic of the operation is in RegisterRecipes.logic.ts
    import * as logic from "./RegisterRecipes.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Badge, Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input = [];

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    async function register_url(name, url, remappable_predicates, doc) {
        const operation = await Recipe.new_remote_recipe_operation(`${options.prefix}/${name}`, url, remappable_predicates, doc);
        Utils.snackbar("Registered " + operation);
    }

    async function register() {
        if (!options.prefix) {
            Recipe.set_errors_at_index(index, "Error: " + "Missing prefix")
            return;
        }

        try {
            for (const part of input) {
                for (const atom of part) {
                    if (atom.predicate === options.predicate) {
                        const data = Utils.split_with_limit(
                            Base64.decode(atom.terms[0].string),
                            '\n',
                            4,
                        );
                        const name = data[0];
                        const url = data[1];
                        const remappable_predicates = data.length > 2 ? data[2].split(' ').filter(pred => pred.length > 0) : [];
                        const doc = data.length > 3 ? data[3] : '';
                        await register_url(name, url, remappable_predicates, doc);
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
        <InputGroupText style="width: 7em;">&amp;r/</InputGroupText>
        <Input type="text"
               bind:value={options.prefix}
               placeholder="prefix"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 7em;">Predicate</InputGroupText>
        <Input type="text"
               bind:value={options.predicate}
               placeholder="__base64__"
               oninput={edit}
        />
    </InputGroup>
    {#snippet output()}
        <div >
            <Button block onclick={register}>Register</Button>
        </div>
    {/snippet}
</Operation>
