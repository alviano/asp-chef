// The ingredient selected with the keyboard, when no field is in use (keys in SelectionKeys.svelte).
//
// It has not the focus of the browser: the shortcuts of the page work only if nothing has it.
import type {Ingredient} from "$lib/core/recipe_format";
import {INTERCEPTOR} from "$lib/insertion";
import {is_phone} from "$lib/phone.svelte";
import {recipe} from "$lib/stores";
import {tick} from "svelte";
import {get} from "svelte/store";

export const selection = $state({
    id: undefined as string | undefined,
    anchor: undefined as string | undefined,    // the other end, if many consecutive ones are selected: `id` is the end that the keys move
    last: undefined as string | undefined,      // the ingredient used last, selected or not
    added: undefined as string | undefined,     // just added, while who added it is still in another field: G selects it
    focus: undefined as 'ingredient' | 'elsewhere' | undefined,     // what has the focus of the browser: these keys do not work
    in_filter: false,       // it is the field that finds an operation: Tab goes to the recipe
    focus_id: undefined as string | undefined,      // the ingredient that has it
    jump: '',       // what is typed to go to an ingredient: its number, or how many above (-) and below (+)
});

const SETTLED = 600;    // ms, also for the scroll

const ingredients = () => get(recipe) as Ingredient[];
const index_of = (id: string | undefined) => id === undefined ? -1 : ingredients().findIndex(ingredient => ingredient.id === id);

/** Its index, or -1. */
export const selected_index = () => index_of(selection.id);

/** The first and the last of those selected (the same, if it is one). */
export function selected_range(): {first: number, last: number} | undefined {
    const index = selected_index(), anchor = index_of(selection.anchor);
    return index === -1 ? undefined : anchor === -1 ? {first: index, last: index} : {first: Math.min(index, anchor), last: Math.max(index, anchor)};
}

/** Those with an outline: selected, or used last. */
export function outlined_range(): {first: number, last: number} | undefined {
    const index = outlined_index();
    return selected_range() ?? (index === -1 ? undefined : {first: index, last: index});
}

/** The ingredient used last, that G selects again, if nothing is selected or in use. */
export const left_id = () => selection.focus === undefined && selection.id === undefined && selection.added === undefined ? selection.last : undefined;

/** The index of the one with an outline, selected or used last: the keys work from it. Or -1. */
export const outlined_index = () => selected_index() !== -1 ? selected_index() : index_of(left_id());

/**
 * The index of the ingredient that has a new one after it or above it: the one in use, else the outlined one. Or -1, for the end.
 * If many are selected: the last of them or, for a place `above`, the first.
 * Who uses an ingredient without title bar (the slider or the text of a tutorial) is not there to edit: it must be selected.
 */
export function place_index(above = false): number {
    const in_use = index_of(ingredient_around(document.activeElement));
    const index = in_use !== -1 ? in_use : outlined_range()?.[above ? 'first' : 'last'] ?? -1;
    const ingredient = ingredients()[index];
    return ingredient?.options.hide_header && selected_range() === undefined ? -1 : index;
}

/** What is typed after `text`, if `key` can be a part of it. */
export function type_jump(text: string, key: string): string | undefined {
    if (key === '+' || key === '-') {
        return /\d/.test(text) ? undefined : key;
    } else if (key === 'Backspace' && text !== '') {
        return text.slice(0, -1);
    }
    return /^\d$/.test(key) && text.length < 5 && !(key === '0' && !/\d/.test(text)) ? text + key : undefined;
}

/** The index where the jump goes, if there is a number. */
export function jump_target(text: string, from: number, length: number): number | undefined {
    const number = Number(text);
    if (!/\d/.test(text) || length === 0) {
        return undefined;
    }
    return Math.max(0, Math.min(length - 1, /^\d/.test(text) ? number - 1 : from + number));
}

/** Whether other digits would go out of the recipe: no need to wait for them. */
export function jump_is_complete(text: string, length: number): boolean {
    return /\d/.test(text) && Math.abs(Number(text)) * 10 > length;
}

const elements = () => [...document.getElementById('recipe_ingredients')?.children ?? []] as HTMLElement[];
const column = () => document.getElementById('recipe_panel_column').getBoundingClientRect();

/** Whether there is something of it to select: not in a closed group of hidden ingredients (the first one has its row). */
const is_shown = (item: HTMLElement) => [...item.children as HTMLCollectionOf<HTMLElement>].some(child =>
    child.matches('.ingredient-content, .hidden-ingredients, .hidden-ingredient') && child.offsetHeight > 0);

/** The ingredient that contains the element. */
export function ingredient_around(element: Element | null): string | undefined {
    const index = element ? elements().findIndex(item => item.contains(element)) : -1;
    return ingredients()[index]?.id;
}

/** Where the keys start from: the selected ingredient, the one used last, or the first in view. */
export function current_index(): number {
    const index = [selection.id, selection.last].map(index_of).find(index => index !== -1);
    if (index !== undefined) {
        return index;
    }
    const top = column().top + 40;      // not one that is almost out
    return Math.max(0, elements().findIndex(item => is_shown(item) && item.getBoundingClientRect().bottom > top));
}

export function select(index: number, block: ScrollLogicalPosition = 'nearest') {
    const ingredient = ingredients()[index];
    if (ingredient === undefined) {
        return;
    }
    selection.id = selection.last = ingredient.id;
    selection.added = selection.anchor = undefined;
    scroll_to(index, block, () => selection.id === ingredient.id);
}

/** Selects from one to the other: the keys go on from `end`. */
export function select_range(start: number, end: number) {
    select(end);
    selection.anchor = start === end ? undefined : ingredients()[start]?.id;
}

/** Selects also those until `index`, from the end that does not move: by default, of what is selected or was used last. */
export function extend_to(index: number, start = [selection.anchor, selection.id, selection.last].map(index_of).find(index => index !== -1) ?? index) {
    const items = elements();
    while (index > start && items[index + 1] && !is_shown(items[index + 1])) {      // a closed group of hidden ingredients: all of them
        index++;
    }
    select_range(start, index);
}

/** The next one is selected too, or the last one is not anymore. */
export function extend(step: 1 | -1) {
    const items = elements();
    let from = outlined_index();
    if (from === -1) {
        select(current_index());
        return;
    }
    while (step === -1 && from > 0 && !is_shown(items[from])) {     // the row of a closed group is in the first one
        from--;
    }
    const index = next_index(from, step);
    if (index !== -1) {
        extend_to(index);
    }
}

/** How many of them are in a closed group of hidden ingredients. */
export const hidden_among = (first: number, last: number) => elements().slice(first, last + 1)
    .filter(item => ![...item.children as HTMLCollectionOf<HTMLElement>].some(child => child.matches('.ingredient-content, .hidden-ingredient') && child.offsetHeight > 0)).length;

function scroll_to(index: number, block: ScrollLogicalPosition, still_wanted: () => boolean) {
    const element = elements()[index];
    // of a long one, the start
    const scroll = () => element?.scrollIntoView({behavior: 'smooth', block: element.offsetHeight > column().height ? 'start' : block});
    scroll();
    setTimeout(() => {      // what is new was still taking its place
        const {top, bottom} = column(), y = element?.getBoundingClientRect().top;
        if (still_wanted() && element?.isConnected && (y < top || y > bottom - 40)) {
            scroll();
        }
    }, SETTLED);
}

/**
 * After the user added an ingredient: the recipe goes to it. It is selected too, so that Enter edits it, unless the user is
 * in a field (e.g., that of the list of operations, to add others) or on a button reached with the keyboard.
 */
export async function show_added(id: string) {
    await tick();
    const index = index_of(id), active = document.activeElement as HTMLElement | null;
    if (index === -1) {
        return;
    }
    if (is_phone() || ingredients()[index].operation === INTERCEPTOR) {     // no keys there, or nothing to edit
        scroll_to(index, 'nearest', () => true);
    } else if (active === null || active === document.body || !active.matches(':focus-visible')) {
        active?.blur();
        select(index);
    } else {
        selection.id = undefined;
        selection.last = selection.added = id;
        scroll_to(index, 'nearest', () => selection.added === id);
    }
}

/** After an undo: the recipe goes to the ingredient that changed. It is selected too, if nothing is in use. */
export async function show_changed(id: string) {
    await tick();
    const index = index_of(id);
    if (index === -1 || !is_shown(elements()[index])) {
        return;
    }
    if (is_phone() || ingredients()[index].operation === INTERCEPTOR || (document.activeElement ?? document.body) !== document.body) {
        scroll_to(index, 'nearest', () => true);
    } else {
        select(index);
    }
}

/** The next one, or the previous one, from there: not those that show nothing. Or -1. */
export function next_index(from: number, step: 1 | -1): number {
    const items = elements();
    let index = from + step;
    while (items[index] && !is_shown(items[index])) {
        index += step;
    }
    return items[index] ? index : -1;
}

/** Selects the next one, or the previous one, also from the one used last: not those that show nothing. */
export function select_next(step: 1 | -1) {
    const from = outlined_index();
    if (from === -1) {
        select(current_index());
        return;
    }
    const index = next_index(from, step);
    select(index !== -1 ? index : from);
}

// what a click uses, and the title that selects the ingredient
const IN_USE = 'a, button, input, textarea, select, label, summary, dialog, [contenteditable="true"], [role="separator"], .cm-editor';

/** After a click where there is nothing to use: the focus goes to the field the ingredient is for, if it has one (the question of an assistant). */
export function edit_clicked(element: Element | null) {
    if (is_phone() || element?.closest(IN_USE) || document.getSelection()?.isCollapsed === false) {      // not who selects some text
        return;
    }
    // no scroll: the click can be on a message far from it
    element?.closest('.ingredient-body')?.querySelector<HTMLElement>('[data-first-field]:enabled')?.focus({preventScroll: true});
}

/** The focus goes to the field it is for, or to its first field (or button, without fields). */
export function edit_selected() {
    const body = elements()[selected_index()]?.querySelector('.ingredient-body');
    const usable = (selector: string) => [...body?.querySelectorAll<HTMLElement>(selector) ?? []]
        .find(element => element.offsetWidth > 0 && !element.matches(':disabled'));
    (usable('[data-first-field]') ?? usable('[contenteditable="true"], textarea, select, input') ?? usable('button'))?.focus();
}
