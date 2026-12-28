<script module>
    // the logic of the operation is in Instances.logic.ts
    import * as logic from "./Instances.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const derived_facts_store = logic.derived_facts_store;
    export const set_derived_facts = logic.set_derived_facts;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from '$lib/Operation.svelte';
    import { onMount, onDestroy } from 'svelte';
    import InstancesView from './+Instances.svelte';

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input_data = $state.raw([]);

    onMount(() => Recipe.show_in_view(id, (data) => { input_data = data; }));
    onDestroy(() => { Recipe.hide_view(id); derived_facts_store.delete(id); });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div class="paper" data-theme="chef">
            <InstancesView {id} inputData={input_data} bind:options {index} />
        </div>
    {/snippet}
</Operation>
