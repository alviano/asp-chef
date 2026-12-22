<script>
    import {Recipe} from "$lib/recipe";
    import {Input} from "@sveltestrap/sveltestrap";
    import {onDestroy, onMount, tick, untrack} from "svelte";
    import {keydown} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";
    import {v4 as uuidv4} from "uuid";
    import Javascript from "$lib/operations/Javascript.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";

    /**
     * @typedef {Object} Props
     * @property {any} index
     * @property {string} [style]
     */

    /** @type {Props} */
    let { index, style = '' } = $props();

    let filter = $state('');
    let filter_focused = $state(false);
    let components = $state.raw([]);  // component constructors: never proxy them
    let component_to_add = $state.raw(null);

    $effect.pre(() => {
        if (filter === 'TEST-3faf3fb6-5c02-451a-be19-2a55708d5194') {
            consts.TESTING = true;
        }
    });

    async function load_components(filter) {
        components = Recipe.operation_components(filter);
    }

    async function add_operation(component_index) {
        if (component_index >= components.length) {
            Utils.snackbar("Invalid selection");
            return;
        }
        component_to_add = components[component_index];
        await tick();
        component_to_add = null;
    }

    async function onkeydown(event) {
        if (event.key === 'Enter') {
            await add_operation(0);
        } else if (event.key >= '1' && event.key <= '9') {
            await add_operation(parseInt(event.key));
        } else if (event.key === '0') {
            await add_operation(10);
        } else {
            return;
        }
        event.preventDefault();
    }

    function keybinding(number, filter_focused) {
        if (!filter_focused) {
            return undefined;
        } else if (number === 0) {
            return consts.SYMBOLS.NEW_LINE;
        } else if (number < 10) {
            return number;
        } else if (number === 10) {
            return 0;
        } else {
            return undefined;
        }
    }

    const keydown_uuid = uuidv4();

    onMount(() => {
        if (index === undefined) {
            $keydown.push([keydown_uuid, (event) => {
                if (event.uKey === 'F') {
                    document.getElementById("OperationsDetail-search").focus()
                    Utils.snackbar("Ready to filter operations!");
                    return true;
                }
            }]);
        }
    });

    onDestroy(() => {
        $keydown = $keydown.filter(key_value => key_value[0] !== keydown_uuid);
    });

    $effect.pre(() => {
        const the_filter = filter;
        untrack(() => load_components(the_filter));
    });
</script>

<Popover block placement="right" title="Filter operations">
    {#snippet value()}
        <div>
            <p>Use a regular expression to filter the list of operation.</p>
            {#if index === undefined}
                <p>Jump to this filter with the keybinding <code>F</code>.</p>
            {/if}
            <p>
                When filtering, the keybinding shown in the buttons below can be used to add ingredients to the recipe.
            </p>
        </div>
    {/snippet}
    <Input type="search"
           id="OperationsDetail-search"
           data-testid="OperationsDetail-search"
           bind:value={filter}
           placeholder=">>> Filter operations..."
           autocomplete="off"
           onkeydown={onkeydown}
           onfocus={() => filter_focused = true}
           onblur={() => filter_focused = false}
    />
</Popover>
<div {style}>
    {#each components as component, number}
        {#if Recipe.is_remote_javascript_operation(component)}
            <Javascript id={undefined} options={undefined} {index} add_to_recipe={undefined}
                    keybinding={keybinding(number, filter_focused)} remote_name={component} />
        {:else if Recipe.is_remote_recipe_operation(component)}
            <RecipeOperation id={undefined} options={undefined} {index} add_to_recipe={undefined}
                    keybinding={keybinding(number, filter_focused)} remote_name={component} />
        {:else}
            {@const OperationComponent = component}
            <OperationComponent id={undefined} options={undefined} {index} add_to_recipe={undefined}
                          keybinding={keybinding(number, filter_focused)} />
        {/if}
    {/each}
</div>

{#if component_to_add}
    {#if Recipe.is_remote_javascript_operation(component_to_add)}
        <Javascript id={undefined} options={undefined} {index} add_to_recipe={true} keybinding={undefined} remote_name={component_to_add} />
    {:else if Recipe.is_remote_recipe_operation(component_to_add)}
        <RecipeOperation id={undefined} options={undefined} {index} add_to_recipe={true} keybinding={undefined} remote_name={component_to_add} />
    {:else}
        {@const ComponentToAdd = component_to_add}
        <ComponentToAdd id={undefined} options={undefined} {index} add_to_recipe={true} keybinding={undefined} />
    {/if}
{/if}