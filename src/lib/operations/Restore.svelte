<script module>
    // the logic of the operation is in Restore.logic.ts
    import * as logic from "./Restore.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {go_to_ingredient} from "$lib/go_to";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {STORE, store_name} from "$lib/stored";
    import {recipe} from "$lib/stores";
    import {Button} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    const stores = $derived($recipe.flatMap(({id, operation, options}, position) => {
        if (operation !== STORE) {
            return [];
        }
        const models = ui.outputs[position]?.models;
        const note = position > index ? 'below' : !options.apply ? 'skipped' : models === undefined ? '' : `${models} ${models === 1 ? 'model' : 'models'}`;
        return [{id, position, usable: position < index && options.apply, text: `${store_name($recipe, position)}${note && ` (${note})`}`}];
    }));
    const chosen = $derived(stores.find(store => store.id === options.store));

    const choices = $derived([
        ...(options.store ? [] : [['', stores.length > 0 ? 'Choose a Store' : 'No Store in the recipe']]),
        ...(options.store && !chosen ? [[options.store, 'Not in the recipe']] : []),    // removed, or inside a Recipe
        ...stores.map(store => [store.id, store.text]),
    ]);

    const fields = $derived([
        {key: 'store', label: 'Stored models', help: "Those of an ingredient Store above this one", main: true, testid: 'Restore-store',
            choices, unavailable: stores.filter(store => !store.usable).map(store => store.id)},
        {key: 'echo', label: 'Add to the input', help: "Each model is joined with each stored one; if off, the input is dropped", main: true},
    ]);

    function move_below() {
        const to = chosen.position;
        Recipe.move_operation(index, to);
        go_to_ingredient(to);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    {#if chosen?.position > index}
        <div class="px-3 pb-2">
            <Button size="sm" onclick={move_below} data-testid="Restore-move">Move this ingredient below {store_name($recipe, chosen.position)}</Button>
        </div>
    {/if}
</Operation>
