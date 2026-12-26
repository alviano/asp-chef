<script>
    import {Recipe} from "$lib/recipe";
    import {Icon, Input} from "$lib/ui";
    import {onDestroy, onMount, tick, untrack} from "svelte";
    import {keydown} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";
    import {v4 as uuidv4} from "uuid";
    import Javascript from "$lib/operations/Javascript.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";
    import Operation from "$lib/Operation.svelte";
    import AddOperation from "$lib/AddOperation.svelte";
    import {interceptor_index} from "$lib/insertion";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";

    /**
     * @typedef {Object} Props
     * @property {any} index
     * @property {string} [style]
     */

    /** @type {Props} */
    let { index, style = '' } = $props();

    let list = $state();
    let filter = $state('');
    let filter_focused = $state(false);
    let operations = $state.raw([]);  // names of operations (their components are loaded when added)
    let operation_to_add = $state.raw(null);

    const interceptor = $derived(index === undefined && !ui.readonly_ingredients ? interceptor_index($recipe) : -1);

    $effect.pre(() => {
        if (filter === 'TEST-3faf3fb6-5c02-451a-be19-2a55708d5194') {
            consts.TESTING = true;
        }
    });

    async function load_operations(filter) {
        operations = Recipe.operations(filter);
        if (list) {
            list.scrollTop = 0;     // from the first one found
        }
    }

    async function add_operation(component_index) {
        if (component_index >= operations.length) {
            Utils.snackbar("Invalid selection", {color: 'warning'});
            return;
        }
        operation_to_add = operations[component_index];
        await tick();
        operation_to_add = null;
    }

    /** The digit typed with Alt, or undefined. By physical key, as Alt can change the character (on a Mac, Option+1 is ¡). */
    function alt_digit(event) {
        if (!event.altKey || event.ctrlKey || event.metaKey) {
            return undefined;
        }
        return /^Digit([0-9])$/.exec(event.code)?.[1];
    }

    function type_text(input, text) {
        input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input', {bubbles: true}));  // update the bound value
    }

    async function onkeydown(event) {
        const digit = alt_digit(event);
        if (digit !== undefined) {
            event.preventDefault();  // also prevents the browser from switching tab
            type_text(event.currentTarget, digit);
            return;
        }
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
        untrack(() => load_operations(the_filter));
    });
</script>

<div class={['operations-filter', interceptor !== -1 && 'operations-intercepted']}>
<span class="operations-magnifier"><Icon name="search" /></span>
<Popover block placement="right" title="Filter operations">
    {#snippet value()}
        <div>
            <p>Use a regular expression to filter the list of operation.</p>
            {#if index === undefined}
                <p>Jump to this filter with the keybinding <code>F</code> (<code>Esc</code> before, if another field is in use).</p>
            {/if}
            <p>
                When filtering, the keybinding shown in the buttons below can be used to add ingredients to the recipe.
                To type a digit in the filter, use <code>Alt</code> (e.g., <code>Alt+1</code> for <code>1</code>).
            </p>
        </div>
    {/snippet}
    <Input type="search"
           id="OperationsDetail-search"
           data-testid="OperationsDetail-search"
           bind:value={filter}
           placeholder="Find an operation"
           autocomplete="off"
           onkeydown={onkeydown}
           onfocus={() => filter_focused = true}
           onblur={() => filter_focused = false}
    />
</Popover>
{#if index === undefined && !filter && !filter_focused}
    <button type="button" class="operations-shortcut" title="Press Esc (to leave the field in use, if any) and then F to go to this field"
            onclick={() => document.getElementById('OperationsDetail-search').focus()}>Esc F</button>
{/if}
</div>
<div class="operations-list" {style} bind:this={list}>
    {#each operations as operation, number (operation)}
        {#if Recipe.is_remote_javascript_operation(operation)}
            <Javascript id={undefined} options={undefined} {index} add_to_recipe={undefined}
                    keybinding={keybinding(number, filter_focused)} remote_name={operation} />
        {:else if Recipe.is_remote_recipe_operation(operation)}
            <RecipeOperation id={undefined} options={undefined} {index} add_to_recipe={undefined}
                    keybinding={keybinding(number, filter_focused)} remote_name={operation} />
        {:else}
            <!-- the button to add the operation: its component is not needed (loaded when the ingredient is shown) -->
            <Operation id={undefined} {operation} {index} add_to_recipe={undefined}
                       default_extra_options={Recipe.operation_default_extra_options(operation)}
                       keybinding={keybinding(number, filter_focused)} />
        {/if}
    {/each}
</div>

{#if operation_to_add}
    <AddOperation operation={operation_to_add} {index} />
{/if}
