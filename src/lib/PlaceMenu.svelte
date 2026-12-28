<script lang="ts">
    // The menu of Input or Output: where it is, and other commands of the panel.
    import {move_to, NAMES, place_of, position_of, show_line, type Panel} from "$lib/places.svelte";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Icon, Menu} from "$lib/ui";
    import type {MenuEntry} from "$lib/ui/Menu.svelte";
    import type {Place} from "$lib/view";
    import ShiftBin from "$lib/ShiftBin.svelte";
    import {tick} from "svelte";

    let {panel, commands = [], clear = undefined, pointed = false}:
        {panel: Panel, commands?: MenuEntry[], clear?: () => void, pointed?: boolean} = $props();    // clear: with Shift (see ShiftBin.svelte)

    const position = $derived(position_of(panel, $recipe));
    const the_place = $derived(place_of(panel));

    function set_place(place: Place) {
        if (panel === 'input') {
            ui.input_place = place;
        } else {
            ui.output_place = place;
        }
    }

    async function after_ingredient() {
        move_to(panel, panel === 'input' ? 1 : $recipe.length);
        await tick();
        show_line(panel);
    }

    const place_entry = (place: Place, label: string): MenuEntry =>
        ({label, checked: the_place === place, onclick: () => set_place(place), testid: `PlaceMenu-${panel}-${place}`});
    const groups = $derived([
        {title: `Show ${NAMES[panel]}`, entries: [
            place_entry('side', 'At the side'), place_entry('recipe', 'In the recipe'), place_entry('hidden', 'Hidden'),
        ]},
        {title: the_place === 'recipe' ? 'In the recipe' : 'On the page of the recipe', entries: [
            {label: panel === 'input' ? 'At the start' : 'At the end', checked: position === undefined, onclick: () => move_to(panel, undefined)},
            {label: 'After an ingredient', checked: position !== undefined, disabled: $recipe.length === 0, onclick: after_ingredient,
                note: position === undefined ? undefined : `#${position}`,
                help: 'Then drag it where you want. ' + (panel === 'input' ? 'The data still enters at the start of the recipe.' : 'It is still the final result of the recipe.')},
        ]},
        ...(commands.length > 0 ? [{entries: commands}] : []),
    ]);
</script>

{#snippet menu()}
    <Menu label="{NAMES[panel]} menu" {groups} size="sm" data-testid="PlaceMenu-{panel}"><Icon name="three-dots" /></Menu>
{/snippet}

{#if clear}
    <ShiftBin title="Clear" label="Clear {NAMES[panel]}" testid="PlaceMenu-{panel}-shift-clear" {pointed} onclick={clear}>{@render menu()}</ShiftBin>
{:else}
    {@render menu()}
{/if}
