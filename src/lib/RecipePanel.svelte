<script>
    import {Recipe} from "$lib/recipe";
    import {flip} from "svelte/animate";
    import {dndzone} from "svelte-dnd-action";
    import {fromAction} from "svelte/attachments";
    import {recipe} from "$lib/stores";
    import {reactive_options, settings, ui} from "$lib/state.svelte";
    import {Button, Card, CardBody, Icon, Input, InputGroup} from "$lib/ui";
    import IngredientHeader from "$lib/IngredientHeader.svelte";
    import IngredientGap from "$lib/IngredientGap.svelte";
    import InterceptorLine from "$lib/InterceptorLine.svelte";
    import PlaceLine from "$lib/PlaceLine.svelte";
    import {read_shift, release_shift} from "$lib/shift.svelte";
    import {after, drag, PANELS} from "$lib/places.svelte";
    import {left_id, selection} from "$lib/selection.svelte";
    import {INTERCEPTOR} from "$lib/insertion";
    import Nop from "$lib/operations/Nop.svelte";
    import LazyOperation from "$lib/LazyOperation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {has_mouse, is_phone} from "$lib/phone.svelte";
    import ShortcutHints from "$lib/ShortcutHints.svelte";
    import EmptyRecipe from "$lib/EmptyRecipe.svelte";
    import NewVersion from "$lib/NewVersion.svelte";
    import Welcome from "$lib/Welcome.svelte";
    import Javascript from "$lib/operations/Javascript.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";

    function fix_ingredient(index, id) {
        const operation = /** @type {HTMLInputElement} */ (document.querySelector(`div[data-fix-ingredient-index='${index}'] input`)).value;
        Recipe.fix_operation(id, index, operation);
    }

    // Input and Output (snippets), if they are in the recipe
    let {input = undefined, output = undefined} = $props();
    const panels = $derived({input, output});
    // those after the ingredients, by id; a panel elsewhere has a line there, for who can edit the recipe
    const at = (id) => PANELS.filter(panel => after(panel) === id && (panels[panel] || (id !== undefined && small_bars)));
    const drop_line = (position) => drag.panel !== undefined && drag.position === position;

    // Not $state: a deep proxy would give operations proxies of their options, so that edits would not reach the
    // recipe store and options could not be sent to web workers.
    let items = $state.raw([]);
    let dragDisabled = $derived(ui.drag_disabled);
    
    // Ingredients without title bar, for who can edit the recipe: a small bar appears on them. Those that show nothing (their
    // height is 0) are listed in a thin row, one for each group of consecutive ones.
    const small_bars = $derived(ui.show_ingredient_headers && !ui.readonly_ingredients);
    let heights = $state({});       // by id
    let expanded = $state({});      // the open groups, by id of their first ingredient
    let settled = $state(false);    // not while the page loads: every ingredient is empty at first
    $effect(() => {
        if (ui.processing_index >= items.length) {
            settled = true;
        }
    });
    const hidden = $derived(items.map(item => settled && item.options.hide_header && item.operation !== INTERCEPTOR && heights[item.id] === 0));

    /** The indexes of the consecutive hidden ingredients around the given one. */
    function hidden_group(index) {
        let first = index, last = index;
        while (hidden[first - 1]) {
            first--;
        }
        while (hidden[last + 1]) {
            last++;
        }
        return Array.from({length: last - first + 1}, (_, i) => first + i);
    }

    // the space after an ingredient; the interceptor has its own line, and ingredients without title bar are together
    function has_gap(index) {
        const item = items[index], next = items[index + 1];
        return item.operation !== INTERCEPTOR && (item.options.stop ||
            (next?.operation !== INTERCEPTOR && !(item.options.hide_header && next?.options.hide_header)));
    }

    // the keys useful now: below the ingredient selected, in use, just added or used last (there, in the line of the interceptor, or below
    // the ingredients without title bar that are with it), or at the end (-1)
    const with_hints = $derived(small_bars && ui.show_help && settled && !is_phone() && has_mouse() && !ui.tour &&
        (items.length > 0 || (settings.tour && settings.news) || ui.recipe_input !== ''));
    const hints_at = $derived.by(() => {
        const id = (selection.focus === undefined ? selection.id : selection.focus_id) ?? selection.added ?? left_id();
        let index = id === undefined ? -1 : items.findIndex(item => item.id === id);
        while (index !== -1 && index < items.length && items[index].operation !== INTERCEPTOR && !has_gap(index)) {
            index++;
        }
        return index < items.length ? index : -1;
    });

    const flipDurationMs = 300;
    async function handleDndConsider(e) {
        items = e.detail.items;
        document.body.classList.add('dragging');
    }
    async function handleDndFinalize(e) {
        document.body.classList.remove('dragging');
        for (let index = 0; index < $recipe.length; index++) {
            // also from the dragged one, if it is again in its place: its component is a new one, with nothing to show
            const id = e.detail.items[index]?.id;
            if ($recipe[index]?.id !== id || id === e.detail.info.id) {
                Recipe.invalidate_cached_output(index);
                break;
            }
        }
        recipe.set(e.detail.items);
    }

    // a click in the empty space gives the focus to the list (dndzone makes it focusable), and the shortcuts of the page would not work
    function release_click(event) {
        if (!event.currentTarget.matches(':focus-visible')) {
            event.currentTarget.blur();
        }
    }

    let unsubscribe = null;

    onMount(async () => {
        unsubscribe = recipe.subscribe((value) => {
            // shallow copies: the store is often updated in place (same array, same ingredients), which runes
            // would not see as a change; copies make the {#each} below re-read every ingredient
            items = value.map(ingredient => ({...ingredient}));
        });
    });

    onDestroy(() => {
        unsubscribe();
    });
</script>

<svelte:window onkeydowncapture={read_shift} onkeyupcapture={read_shift} onblur={release_shift} />

<Card class={['p-0 recipe-panel', small_bars && 'recipe-editable']}>
    <CardBody class="p-0">
        {#if items.length === 0 && ui.recipe_input === '' && !settings.tour && !ui.tour}
            <Welcome />
        {:else if items.length === 0 && ui.recipe_input === '' && !settings.news && !ui.tour}
            <NewVersion />
        {:else if items.length === 0 && settled && !ui.readonly_ingredients && !ui.tour}
            <EmptyRecipe />
        {/if}
        {#if input && ui.input_after === undefined}<div class="recipe-io">{@render input()}</div>{/if}
        {#if drop_line(0)}<div class="drop-line"></div>{/if}
        {#if small_bars && items.length > 0 && items[0].operation !== INTERCEPTOR}
            <div class="recipe-start"><IngredientGap index={-1} /></div>
        {/if}
        <section id="recipe_ingredients" style="padding-bottom: {output && ui.output_after === undefined ? 0 : '20em'};" {@attach fromAction(dndzone, () => ({items, dragDisabled, flipDurationMs, useCursorForDetection: true}))} onconsider={handleDndConsider} onfinalize={handleDndFinalize} onfocus={release_click}>
            {#each items as item, index (item.id)}
                <div animate:flip="{{duration: flipDurationMs}}"
                     class={['ingredient-item', ui.show_ingredient_headers && !item.options.hide_header && 'ingredient-place', selection.id === item.id && 'ingredient-selected', selection.added === item.id && 'ingredient-added',
                         with_hints && left_id() === item.id && 'ingredient-left']}>
                    {#if small_bars && item.options.hide_header && item.operation !== INTERCEPTOR}
                        {#if hidden[index]}
                            {const group = $derived(hidden_group(index))}
                            {#if group[0] === index}
                                <button type="button" class="hidden-ingredients" aria-expanded={!!expanded[item.id]}
                                        onclick={() => { expanded[item.id] = !expanded[item.id]; }} data-testid="RecipePanel-hidden">
                                    <Icon name={expanded[item.id] ? 'chevron-down' : 'chevron-right'} />
                                    {group.length} hidden {group.length === 1 ? 'ingredient' : 'ingredients'}:
                                    <span>{group.map(i => items[i].operation).join(', ')}</span>
                                </button>
                            {/if}
                            {#if expanded[items[group[0]].id]}
                                <div class="hidden-ingredient"><IngredientHeader operation={item.operation} {index} options={item.options} floating /></div>
                            {/if}
                        {:else}
                            <div class="floating-bar"><IngredientHeader operation={item.operation} {index} options={item.options} floating /></div>
                        {/if}
                    {/if}
                    <div class="ingredient-content" bind:offsetHeight={heights[item.id]}>
                    {#if item.operation === INTERCEPTOR}
                        {#if small_bars}<InterceptorLine {index} hints={with_hints && hints_at === index} />{/if}
                    {:else if Recipe.is_remote_javascript_operation(item.operation)}
                        <Javascript remote_name={item.operation} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.is_remote_recipe_operation(item.operation)}
                        <RecipeOperation remote_name={item.operation} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.has_operation_type(item.operation)}
                        <LazyOperation operation={item.operation} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.has_operation_type(`@deprecated/${item.operation}`)}
                        <LazyOperation operation={`@deprecated/${item.operation}`} id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else}
                        <Nop id={item.id} bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)} index={index} add_to_recipe={undefined} keybinding={undefined} />
                        <div class="alert-warning p-3" data-fix-ingredient-index={index}>
                            <h5 class="alert-heading">Oops!</h5>
                            Unknown operation replaced by Nop: {item.operation}.
                            Can you fix it manually?
                            <InputGroup>
                                <Input rows={10} value={item.operation} />
                                <Button onclick={() => fix_ingredient(index, item.id)}>Fix</Button>
                            </InputGroup>
                        </div>
                    {/if}
                    </div>
                    {#if small_bars && has_gap(index)}
                        <IngredientGap {index} hints={with_hints && hints_at === index} />
                    {/if}
                    {#if item.options.stop && ui.show_ingredient_headers}
                        <div class="recipe-stop" data-testid="RecipePanel-stop">
                            <Icon name="pause-fill" />The recipe stops here
                            <Button size="sm" outline onclick={() => Recipe.toggle_stop_at_operation(index)}>Go on</Button>
                        </div>
                    {/if}
                    {#each at(item.id) as panel (panel)}
                        {#if panels[panel]}
                            <div class="recipe-io">{@render panels[panel]()}</div>
                        {:else}
                            <PlaceLine {panel} />
                        {/if}
                    {/each}
                    {#if drop_line(index + 1)}<div class="drop-line"></div>{/if}
                </div>
            {/each}
        </section>
        {#if output && ui.output_after === undefined}<div class="recipe-io recipe-io-end">{@render output()}</div>{/if}
        {#if with_hints && hints_at === -1}
            <ShortcutHints over={!output || ui.output_after !== undefined} />
        {/if}
    </CardBody>
</Card>
