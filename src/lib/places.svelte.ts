// Input and Output can be after an ingredient, in the recipe and on its page. Only their place changes: the data still
// enters at the start of the recipe, and Output is always the final result.
import {get} from "svelte/store";
import type {Ingredient} from "$lib/core/recipe_format";
import {show_part} from "$lib/phone.svelte";
import {ui} from "$lib/state.svelte";
import {recipe} from "$lib/stores";
import type {Place} from "$lib/view";
import {tick} from "svelte";

export type Panel = 'input' | 'output';
export const PANELS: Panel[] = ['input', 'output'];
export const NAMES = {input: 'Input', output: 'Output'};

const ingredients = () => get(recipe) as Ingredient[];

/** While a panel is dragged: the number of ingredients above the place under the pointer. */
export const drag = $state({panel: undefined as Panel | undefined, position: 0});

export function after(panel: Panel): string | undefined {
    return panel === 'input' ? ui.input_after : ui.output_after;
}

function set_after(panel: Panel, id: string | undefined) {
    if (panel === 'input') {
        ui.input_after = id;
    } else {
        ui.output_after = id;
    }
}

/** The number of ingredients above the panel, or undefined if it is in its usual place. */
export function position_of(panel: Panel, the_recipe = ingredients()): number | undefined {
    const index = the_recipe.findIndex(ingredient => ingredient.id === after(panel));
    return index === -1 ? undefined : index + 1;
}

/** Puts the panel after `position` ingredients (at least one), or in its usual place. */
export function move_to(panel: Panel, position: number | undefined) {
    const length = ingredients().length;
    set_after(panel, position === undefined ? undefined : ingredients()[Math.min(Math.max(position, 1), length) - 1]?.id);
}

/** As `move_to`, for who moves the panel in the recipe: Input at the start and Output at the end are in their usual places. */
function drop_at(panel: Panel, position: number) {
    const usual = panel === 'input' ? 0 : ingredients().length;
    move_to(panel, place_of(panel) === 'recipe' && position === usual ? undefined : position);
}

export function place_of(panel: Panel) {
    return panel === 'input' ? ui.input_place : ui.output_place;
}

/** On a page, unless the author chooses: what has a place in the recipe is there, what is at the side usually is for the author. */
export function page_place(panel: Panel): Place {
    return place_of(panel) === 'recipe' || after(panel) !== undefined ? 'recipe' : 'hidden';
}

/** The ingredients still in the recipe can be fewer: a panel after a removed one goes after the previous one. */
export function still_there(id: string | undefined, before: string[], now: string[]): string | undefined {
    if (id === undefined || now.includes(id)) {
        return id;
    }
    return before.slice(0, Math.max(before.indexOf(id), 0)).findLast(other => now.includes(other));
}

let ids: string[] = [];
export function follow_recipe(the_recipe: Ingredient[]) {
    const now = the_recipe.map(ingredient => ingredient.id);
    for (const panel of PANELS) {
        set_after(panel, still_there(after(panel), ids, now));
    }
    ids = now;
}

function position_at(y: number): number {
    const items = [...document.querySelectorAll('#recipe_ingredients > *')];
    return items.filter(item => {
        const rect = item.getBoundingClientRect();
        return rect.top + rect.height / 2 < y;
    }).length;
}

/** Drags a panel, or its line, by its grip: a line shows where it goes, and it moves at the end. */
export function start_drag(panel: Panel, event: PointerEvent) {
    if (event.button !== 0) {
        return;
    }
    event.preventDefault();
    const column = document.getElementById('recipe_panel_column');
    const EDGE = 48;    // near the top and the bottom, the recipe scrolls
    let y = event.clientY, frame = 0;
    const follow = () => {
        const {top, bottom} = column.getBoundingClientRect();
        column.scrollTop += y < top + EDGE ? -12 : y > bottom - EDGE ? 12 : 0;
        drag.position = position_at(y);
        frame = requestAnimationFrame(follow);
    };
    const move = (event: PointerEvent) => {
        y = event.clientY;
        if (drag.panel === undefined) {
            drag.panel = panel;
            document.body.classList.add('dragging');
            follow();
        }
    };
    const end = (event: Event) => {
        cancelAnimationFrame(frame);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        window.removeEventListener('keydown', escape, true);
        if (drag.panel !== undefined && event.type === 'pointerup') {
            drop_at(panel, position_at(y));
        }
        drag.panel = undefined;
        document.body.classList.remove('dragging');
    };
    const escape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            end(event);
        }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('keydown', escape, true);
}

/** The arrows on the grip move the panel by one ingredient. */
export async function move_with_keys(panel: Panel, event: KeyboardEvent) {
    const step = {ArrowUp: -1, ArrowDown: 1}[event.key];
    if (step === undefined) {
        return;
    }
    event.preventDefault();
    const length = ingredients().length;
    const position = position_of(panel) ?? (panel === 'input' ? 0 : length);
    drop_at(panel, Math.min(Math.max(position + step, 0), length));
    await tick();   // it may be another element now
    document.querySelector<HTMLElement>(`[data-grip="${panel}"]`)?.focus();
}

export async function show_line(panel: Panel) {
    await show_part('recipe');
    document.querySelector(`[data-place-line="${panel}"]`)?.scrollIntoView({behavior: 'smooth', block: 'center'});
}
