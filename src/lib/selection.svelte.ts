// The ingredient selected with the keyboard, when no field is in use (keys in SelectionKeys.svelte).
//
// It has not the focus of the browser: the shortcuts of the page work only if nothing has it.
import type {Ingredient} from "$lib/core/recipe_format";
import {recipe} from "$lib/stores";
import {get} from "svelte/store";

export const selection = $state({
    id: undefined as string | undefined,
    last: undefined as string | undefined,      // the ingredient used last, selected or not
    focus: undefined as 'ingredient' | 'elsewhere' | undefined,     // what has the focus of the browser: these keys do not work
    focus_id: undefined as string | undefined,      // the ingredient that has it
    jump: '',       // what is typed to go to an ingredient: its number, or how many above (-) and below (+)
});

const SETTLED = 600;    // ms, also for the scroll

const ingredients = () => get(recipe) as Ingredient[];
const index_of = (id: string | undefined) => id === undefined ? -1 : ingredients().findIndex(ingredient => ingredient.id === id);

/** Its index, or -1. */
export const selected_index = () => index_of(selection.id);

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
    const element = elements()[index];
    // of a long one, the start
    const scroll = () => element?.scrollIntoView({behavior: 'smooth', block: element.offsetHeight > column().height ? 'start' : block});
    scroll();
    setTimeout(() => {      // what is new was still taking its place
        const {top, bottom} = column(), y = element?.getBoundingClientRect().top;
        if (selection.id === ingredient.id && element?.isConnected && (y < top || y > bottom - 40)) {
            scroll();
        }
    }, SETTLED);
}

/** The next one, or the previous one: not those that show nothing. */
export function select_next(step: 1 | -1) {
    if (selected_index() === -1) {
        select(current_index());
        return;
    }
    const items = elements();
    let index = selected_index() + step;
    while (items[index] && !is_shown(items[index])) {
        index += step;
    }
    select(items[index] ? index : selected_index());
}

/** The focus goes to its first field (or button, without fields). */
export function edit_selected() {
    const body = elements()[selected_index()]?.querySelector('.ingredient-body');
    const usable = (selector: string) => [...body?.querySelectorAll<HTMLElement>(selector) ?? []]
        .find(element => element.offsetWidth > 0 && !element.matches(':disabled'));
    (usable('[contenteditable="true"], textarea, select, input') ?? usable('button'))?.focus();
}
