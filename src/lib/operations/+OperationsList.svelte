<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Icon, Input} from "$lib/ui";
    import {onDestroy, onMount, tick, untrack} from "svelte";
    import {keydown} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";
    import {v4 as uuidv4} from "uuid";
    import RegisteredCode from "$lib/RegisteredCode.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";
    import Operation from "$lib/Operation.svelte";
    import AddOperation from "$lib/AddOperation.svelte";
    import {interceptor_index} from "$lib/insertion";
    import {valid_recent} from "$lib/recent_operations";
    import {best_first} from "$lib/palette";
    import {found_sections, group_operations, groups_named, open_groups} from "$lib/operation_groups";
    import OperationGroupTitle from "$lib/OperationGroupTitle.svelte";
    import {related_operations} from "$lib/related_operations";
    import {current_index, edit_selected, select} from "$lib/selection.svelte";
    import {settings, ui} from "$lib/state.svelte";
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
    let named = $state.raw([]);         // the groups with that name
    let related = $state(false);        // no name has the text: they are for other words, or for typos
    let operation_to_add = $state.raw(null);

    // The last ones added are also at the top of the whole list. They do not change while the list is in use, or it would move
    // under the pointer.
    let pointer_inside = $state(false);
    let recent = $state.raw([]);
    $effect.pre(() => {
        if (index === undefined && !filter_focused && !pointer_inside) {
            const known = new Set(Recipe.operations(''));
            recent = valid_recent(settings.recent_operations).filter(operation => known.has(operation));
        }
    });
    const shown_recent = $derived(filter === '' ? recent : []);
    const ORDERS = /** @type {const} */ ([['groups', 'Groups'], ['name', 'A–Z']]);
    const grouped = $derived(filter === '' && settings.operations_order === 'groups');
    const sections = $derived.by(() => {
        if (grouped) {
            return group_operations(operations, open_groups());
        }
        return found_sections(operations, named, shown_recent.length > 0 ? 'All' : '');
    });
    // what is in view, as it is numbered
    const all = $derived([...shown_recent, ...sections.flatMap(section => section.open ? section.operations : [])]);
    const starts = $derived.by(() => {      // the number of the first operation of each section
        let next = shown_recent.length;
        return new Map(sections.map(({id, open, operations}) => {
            const start = next;
            next += open ? operations.length : 0;
            return [id, start];
        }));
    });

    let width = $state(0);
    const help_button = $derived(ui.show_help && (filter_focused || filter !== ''));
    const NARROW = 184;     // px: the whole hint would be cut

    const interceptor = $derived(index === undefined && !ui.readonly_ingredients ? interceptor_index($recipe) : -1);

    $effect.pre(() => {
        if (filter === 'TEST-3faf3fb6-5c02-451a-be19-2a55708d5194') {
            consts.TESTING = true;
        }
    });

    async function load_operations(filter) {
        operations = best_first(Recipe.operations(filter), filter);
        named = filter === '' ? [] : groups_named(Recipe.operations(''), filter, operations);
        related = operations.length === 0 && named.length === 0;
        if (related) {
            operations = related_operations(Recipe.operations(''), filter);
        }
        if (list) {
            list.scrollTop = 0;     // from the first one found
        }
    }

    async function add_operation(component_index) {
        if (component_index >= all.length) {
            Utils.snackbar("Invalid selection", {color: 'warning'});
            return;
        }
        operation_to_add = all[component_index];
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
        // to the recipe, as Esc, G and Enter
        if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && index === undefined && $recipe.length > 0) {
            event.preventDefault();
            event.currentTarget.blur();
            select(current_index());
            edit_selected();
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

{#snippet add_button(operation, number)}
    {#if Recipe.is_remote_code_operation(operation)}
        <RegisteredCode id={undefined} options={undefined} {index} add_to_recipe={undefined}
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
{/snippet}

<div class={['operations-filter', interceptor !== -1 && 'operations-intercepted', help_button && 'operations-with-help']} bind:clientWidth={width}>
<span class="operations-magnifier"><Icon name="search" /></span>
<Input type="search"
       id="OperationsDetail-search"
       data-testid="OperationsDetail-search"
       bind:value={filter}
       placeholder={width > 0 && width < NARROW ? 'Find...' : 'Find an operation'}
       aria-label="Find an operation"
       autocomplete="off"
       onkeydown={onkeydown}
       onfocus={() => filter_focused = true}
       onblur={() => filter_focused = false}
/>
{#if index === undefined && !filter && !filter_focused}
    <button type="button" class="operations-shortcut" title="Press Esc (to leave the field in use, if any) and then F to go to this field"
            onclick={() => document.getElementById('OperationsDetail-search').focus()}>Esc F</button>
{:else if help_button}
    <span class="operations-help" data-testid="OperationsDetail-help">
        <Popover placement="right" title="Find an operation">
            {#snippet value()}
                <div>
                    <p>The text can be a regular expression.</p>
                    <p><code>Enter</code> adds the first operation, and a digit the one with that number.</p>
                    <p>To type a digit, use <code>Alt</code> (e.g., <code>Alt+1</code> for <code>1</code>).</p>
                    {#if index === undefined}
                        <p><code>Tab</code> goes to the recipe, to edit the ingredient just added, or the last one in use.</p>
                    {/if}
                </div>
            {/snippet}
            <!-- under the pointer, without taking the focus from the field -->
            <button type="button" tabindex="-1" onpointerdown={(event) => event.preventDefault()}><Icon name="question-circle" /></button>
        </Popover>
    </span>
{/if}
<div class="operations-order" role="group" aria-label="Order of the operations">
    {#each ORDERS as [order, label] (order)}
        <button type="button" aria-pressed={settings.operations_order === order} onclick={() => { settings.operations_order = order; }}>{label}</button>
    {/each}
</div>
</div>
<div class="operations-list" {style} bind:this={list} role="presentation"
     onpointerenter={() => { pointer_inside = true; }} onpointerleave={() => { pointer_inside = false; }}>
    {#if shown_recent.length > 0}
        <div role="group" aria-label="Recent operations" data-testid="OperationsList-recent">
            <div class="operations-title" aria-hidden="true"><Icon name="clock-history" /> Recent</div>
            {#each shown_recent as operation, number (operation)}
                <Popover block interactive placement="right" title="Add {operation} Operation" class="mw-70">
                    {#snippet value()}
                        <div>
                            {#await Recipe.operation_doc(operation, true)}
                                <em>Loading documentation...</em>
                            {:then doc}
                                {@html doc}
                            {/await}
                        </div>
                    {/snippet}
                    <Button block outline class="operation-button" data-operation={operation} aria-label="{operation} (recent)"
                            onmouseenter={() => { ui.hovered_operation = operation; }} onmouseleave={() => { ui.hovered_operation = undefined; }}
                            onfocus={() => { ui.hovered_operation = operation; }} onblur={() => { ui.hovered_operation = undefined; }}
                            onclick={() => add_operation(number)}>
                        {operation}
                        {#if keybinding(number, filter_focused) !== undefined}
                            <code class="float-end" style="pointer-events: none;">[{keybinding(number, filter_focused)}]</code>
                        {/if}
                    </Button>
                </Popover>
            {/each}
        </div>
    {/if}
    {#if related}
        <div class="operations-none" role="status" data-testid="OperationsList-none">
            No operation has this name.
            {#if operations.length > 0}Maybe:{:else}<button type="button" onclick={() => { filter = ''; }}>Show all</button>{/if}
        </div>
    {/if}
    {#each sections as section (section.id)}
        {const start = $derived(starts.get(section.id))}
        <div role={section.title ? 'group' : undefined} aria-label={section.title || undefined} class="operations-section">
            {#if grouped}
                <OperationGroupTitle {section} />
            {:else if section.title}
                <div class="operations-title" aria-hidden="true">{section.title}</div>
            {/if}
            {#if section.open}
                {#each section.operations as operation, position (operation)}
                    {@render add_button(operation, start + position)}
                {/each}
            {/if}
        </div>
    {/each}
</div>

{#if operation_to_add}
    <AddOperation operation={operation_to_add} {index} />
{/if}
