// Undo for the recipe: ingredients added, removed, moved, skipped and so on. What is written in them has the undo of its field,
// and is not touched here: it can be edited between a change and its undo.
//
// Nobody has to say what changes: the recipe is compared before and after. What happens in one go is one step.
import type {Ingredient} from "$lib/core/recipe_format";
import {INTERCEPTOR} from "$lib/insertion";
import {ui} from "$lib/state.svelte";
import {recipe} from "$lib/stores";
import {get} from "svelte/store";

const MAX = 50;
// the options in the menu of every ingredient; the last three do not change the results
const COMMON = ['apply', 'stop', 'on_error', 'show', 'readonly', 'hide_header'];
const ONLY_SHOWN = new Set(['show', 'readonly', 'hide_header']);

interface Places {
    input_after: string | undefined;
    output_after: string | undefined;
}

interface Step {
    label: string;
    before: string[];   // ids
    after: string[];
    // of the ingredients that are not the same: undefined where they are not in the recipe
    changed: Map<string, {before?: Ingredient, after?: Ingredient}>;
    places: {before: Places, after: Places};
    /** Also what is written in the ingredients is of this step: it was not the user in a field, that has its own undo. */
    contents: boolean;
}

// raw: options are sent to web workers, and cannot be proxies
class History {
    undo = $state.raw<Step[]>([]);
    redo = $state.raw<Step[]>([]);
    /** What was just done, for UndoNotice.svelte. */
    notice = $state.raw<string | undefined>(undefined);
}

export const recipe_history = new History();

// options are replaced, never changed in place (see Recipe.edit_operation): a reference is enough
const copy = (the_recipe: Ingredient[]) => the_recipe.map(({id, operation, options}) => ({id, operation, options}) as Ingredient);
const places = (): Places => ({input_after: ui.input_after, output_after: ui.output_after});
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const ids_of = (the_recipe: Ingredient[]) => the_recipe.map(({id}) => id);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

let known: Ingredient[] = [];
let pending: {before: Ingredient[], places: Places, contents?: boolean, timeout: ReturnType<typeof setTimeout>} | undefined;

function describe(before: Ingredient[], after: Ingredient[], changed: Step['changed']): string {
    const name = (the_recipe: Ingredient[], id: string) => {
        const index = the_recipe.findIndex(ingredient => ingredient.id === id);
        return `#${index + 1}. ${the_recipe[index].operation}`;
    };
    const some = (the_recipe: Ingredient[], ids: string[]) => ids.length === 1 ? name(the_recipe, ids[0]) :
        ids.length === the_recipe.length ? 'all ingredients' : `${ids.length} ingredients`;
    const [old_ids, new_ids] = [ids_of(before), ids_of(after)];
    const removed = old_ids.filter(id => !new_ids.includes(id)), added = new_ids.filter(id => !old_ids.includes(id));
    if (removed.length > 0 && added.length > 0) {
        return [...changed.values()].some(({before, after}) => (before ?? after).operation === INTERCEPTOR) ?
            'moved the Interceptor' : 'changed the ingredients';
    } else if (removed.length > 0) {
        return `removed ${some(before, removed)}`;
    } else if (added.length > 0) {
        return `added ${some(after, added)}`;
    } else if (!same(old_ids, new_ids)) {
        const moved = old_ids.find(id => same(old_ids.filter(other => other !== id), new_ids.filter(other => other !== id)));
        return moved === undefined ? 'changed the order' : `moved ${name(before, moved)}`;
    }
    const ids = [...changed.keys()];
    const {before: was, after: is} = changed.get(ids[0]);
    return ids.length === 1 && was.options.apply !== is.options.apply ?
        `${is.options.apply ? 'stopped skipping' : 'skipped'} ${name(after, ids[0])}` : `changed ${some(after, ids)}`;
}

function compare(before: Ingredient[], after: Ingredient[], places_before: Places, contents: boolean): Step | undefined {
    const [old_ids, new_ids] = [ids_of(before), ids_of(after)];
    const [old_ones, new_ones] = [before, after].map(the_recipe => new Map(the_recipe.map(ingredient => [ingredient.id, ingredient])));
    const changed: Step['changed'] = new Map();
    let is_step = !same(old_ids, new_ids);
    for (const id of new Set([...old_ids, ...new_ids])) {
        const was = old_ones.get(id), is = new_ones.get(id);
        if (was?.options !== is?.options || was?.operation !== is?.operation) {
            changed.set(id, {before: was, after: is});
            is_step ||= contents || was.operation !== is.operation || COMMON.some(key => was.options[key] !== is.options[key]);
        }
    }
    return is_step ? {label: describe(before, after, changed), before: old_ids, after: new_ids, changed,
        places: {before: places_before, after: places()}, contents} : undefined;
}

function take_step(contents = false): Step | undefined {
    if (pending === undefined) {
        return undefined;
    }
    const {before, places, timeout} = pending;
    contents ||= pending.contents ?? false;
    clearTimeout(timeout);
    pending = undefined;
    known = copy(get(recipe) as Ingredient[]);
    return compare(before, known, places, contents);
}

/** Ends the step, if something changed. */
export function end_step() {
    const step = take_step();
    if (step) {
        recipe_history.undo = [...recipe_history.undo, step].slice(-MAX);
        recipe_history.redo = [];
        recipe_history.notice = step.after.length < step.before.length || step.contents ? capital(step.label) : undefined;
    }
}

/** The step that has just begun is also of what is written in the ingredients: call it after the first change. */
export function include_contents() {
    if (pending) {
        pending.contents = true;
    }
}

/** The recipe is another one. */
export function forget_history() {
    take_step();
    known = copy(get(recipe) as Ingredient[]);
    recipe_history.undo = recipe_history.redo = [];
    recipe_history.notice = undefined;
}

/** The recipe as it was before the step, and the first ingredient whose results can be others. */
function revert(step: Step, the_recipe: Ingredient[]): {recipe: Ingredient[], first: number} {
    const now = new Map(the_recipe.map(ingredient => [ingredient.id, ingredient]));
    let first = step.before.findIndex((id, index) => id !== step.after[index]);
    if (first === -1) {
        first = step.before.length < step.after.length ? step.before.length : Infinity;
    }
    const result = step.before.map((id, index) => {
        const {before, after} = step.changed.get(id) ?? {};
        if (before === undefined) {
            return now.get(id);
        } else if (after === undefined) {
            return {...before};
        }
        // only what the step changed: the rest can be more recent
        const options: Record<string, unknown> = {...now.get(id).options};
        for (const key of new Set([...Object.keys(before.options), ...Object.keys(after.options)])) {
            if (!same(before.options[key], after.options[key])) {
                if (key in before.options) {
                    options[key] = before.options[key];
                } else {
                    delete options[key];
                }
                first = ONLY_SHOWN.has(key) ? first : Math.min(first, index);
            }
        }
        if (before.operation !== after.operation) {
            first = Math.min(first, index);
        }
        return {...now.get(id), operation: before.operation, options} as Ingredient;
    });
    return {recipe: result, first};
}

/** Undoes the last step, or does it again. `invalidate` is called with the first ingredient to run. */
export function go_back(invalidate: (index: number) => void, again = false) {
    end_step();
    const [from, to] = again ? ['redo', 'undo'] as const : ['undo', 'redo'] as const;
    const step = recipe_history[from].at(-1);
    const the_recipe = get(recipe) as Ingredient[];
    if (step === undefined) {
        return;
    }
    if (!same(step.after, ids_of(the_recipe))) {    // never seen: every change is a step
        forget_history();
        return;
    }
    const {recipe: result, first} = revert(step, the_recipe);
    if (first !== Infinity) {
        invalidate(first);
    }
    recipe.set(result);
    // panels follow the ingredients that are removed: they go back with them, if they were not moved meanwhile
    for (const key of ['input_after', 'output_after'] as const) {
        if (step.places.before[key] !== step.places.after[key] && ui[key] === step.places.after[key]) {
            ui[key] = step.places.before[key];
        }
    }
    const opposite = take_step(step.contents);
    recipe_history[from] = recipe_history[from].slice(0, -1);
    if (opposite) {
        recipe_history[to] = [...recipe_history[to], {...opposite, label: step.label}];
    }
    recipe_history.notice = `${again ? 'Done again' : 'Undone'}: ${step.label}`;
}

/** Whether the keys to undo are for the recipe: not in a field, that has its own undo, nor in a window. The question of
 * an assistant is a field with the focus after its changes to the recipe: if it is empty, there is nothing else to undo. */
export function undo_is_for_recipe(): boolean {
    const element = document.activeElement as HTMLElement | null;
    const in_field = element?.isContentEditable || element?.matches('textarea, select, iframe, ' +
        'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"])');
    const nothing_written = element?.matches('textarea[data-undo-recipe]') && (element as HTMLTextAreaElement).value === '';
    return (!in_field || nothing_written) && !ui.readonly_ingredients && !document.querySelector('dialog[open]') && !document.body.classList.contains('dragging');
}

// before the page, that moves the panels of the ingredients that are removed
recipe.subscribe(() => {
    pending ??= {before: known, places: places(), timeout: setTimeout(end_step)};
});
forget_history();
