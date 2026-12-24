<script module>
    // the logic of the operation is in Store.logic.ts
    import * as logic from "./Store.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {go_to_ingredient} from "$lib/go_to";
    import {interceptor_index} from "$lib/insertion";
    import {Recipe} from "$lib/recipe";
    import {RESTORE, restores_of} from "$lib/stored";
    import {recipe} from "$lib/stores";
    import Options from "$lib/Options.svelte";
    import {Button} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {Utils} from "$lib/utils";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    const restores = $derived(restores_of($recipe, id));

    // where new ingredients go, if it is below this one
    async function restore() {
        const line = interceptor_index($recipe);
        const at = line > index ? line : $recipe.length;
        await Recipe.add_operation(RESTORE, {...Recipe.operation_default_options(RESTORE), store: id, echo: true}, at);
        go_to_ingredient(at);
    }

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    const fields = [
        {key: 'name', label: 'Name', help: "Optional: Restore shows it in its list", placeholder: 'e.g., initial facts', main: true, testid: 'Store-name'},
    ];

    async function copy_to_clipboard() {
        await navigator.clipboard.writeText(id);
        Utils.snackbar("ID ready to be pasted!", {color: 'success'});
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    <div class="options">
        <div class="option-row option-row-wide">
            <span>Restored by</span>
            <div class="option-control flex-wrap" data-testid="Store-restores">
                {#each restores as position (position)}
                    <button type="button" class={['choice', position < index && 'text-danger']} onclick={() => go_to_ingredient(position)}
                            aria-label="Go to #{position + 1}. {RESTORE}"
                            title={position < index ? 'It is above this ingredient: it cannot restore these models' : 'Go to this ingredient'}>#{position + 1}</button>
                {:else}
                    <span class="option-help">no ingredient, for now</span>
                {/each}
                <Button size="sm" onclick={restore} title="Add an ingredient Restore for these models, where new ingredients go" data-testid="Store-add">Add a Restore</Button>
                <Button size="sm" onclick={copy_to_clipboard} title="For recipes written by hand">Copy ID</Button>
                <input type="hidden" value={id} data-testid="Store-id" />
            </div>
        </div>
    </div>
</Operation>
