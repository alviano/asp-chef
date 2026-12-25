<script module>
    // the logic of the operation is in Generate.logic.ts
    import * as logic from "./Generate.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from '$lib/Operation.svelte';
    import { onMount, onDestroy } from 'svelte';
    import GenerateView from './+Generate.svelte';

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let inputData = $state.raw([]);

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            inputData = input;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet output()}
        <div class="paper" data-theme="chef">
            <!-- not keyed on inputData: the view is an editor, recreating it at each run would discard the user's work -->
            <GenerateView {id} {inputData} bind:options {index} />
        </div>
    {/snippet}
</Operation>
