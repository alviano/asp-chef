// Undo for the recipe: ingredients added, removed, moved, skipped and so on, and what the user writes in them or in the input.
//
// Nobody has to say what changes: the recipe is compared before and after. What happens in one go is one step.
//
// While the user is in a field, the keys are for the undo of that field. All that was written there is one step when the user
// leaves it (a visit), none if it is as before. What changes while a recipe is used (USED), or by itself, is never a step.
import type {Ingredient} from "$lib/core/recipe_format";
import {INTERCEPTOR} from "$lib/insertion";
import {ingredient_around} from "$lib/selection.svelte";
import {ui} from "$lib/state.svelte";
import {recipe} from "$lib/stores";
import {get} from "svelte/store";

const MAX = 50;
// the options in the menu of every ingredient; the last three do not change the results
const COMMON = ['apply', 'stop', 'on_error', 'show', 'readonly', 'hide_header'];
const ONLY_SHOWN = new Set(['show', 'readonly', 'hide_header', 'height']);
// options that are not edited: they change while the recipe is used, by operation, or say how it is shown
const USED: Record<string, string[]> = {Slider: ['value'], Table: ['search'], Timer: ['active']};
const LAYOUT = 'height';

interface Places {
    input_after: string | undefined;
    output_after: string | undefined;
}

interface Input {
    text: string;
    encode: boolean;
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
    /** The step is of the input, and only of it. */
    input?: {before: Input, after: Input};
}

// raw: options are sent to web workers, and cannot be proxies
class History {
    undo = $state.raw<Step[]>([]);
    redo = $state.raw<Step[]>([]);
    /** The user has written something that is not a step yet. */
    writing = $state(false);
    /** What was just done, for UndoNotice.svelte and the top bar. */
    notice = $state.raw<string | undefined>(undefined);
}

export const recipe_history = new History();

// options are replaced, never changed in place (see Recipe.edit_operation): a reference is enough
const copy = (the_recipe: Ingredient[]) => the_recipe.map(({id, operation, options}) => ({id, operation, options}) as Ingredient);
const places = (): Places => ({input_after: ui.input_after, output_after: ui.output_after});
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const input_now = (): Input => ({text: ui.recipe_input, encode: ui.encode_input});
const ids_of = (the_recipe: Ingredient[]) => the_recipe.map(({id}) => id);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

let known: Ingredient[] = [];

/** The field in use, or used last, and its ingredient. */
let used: {field: Element, id: string | undefined} | undefined;
/** What the user is writing: `options` are those of the ingredient before it, `input` is the input before it. */
let visit: {field: Element | undefined, id?: string, options?: Ingredient['options'], keys: Set<string>, input?: Input} | undefined;
let pending: {before: Ingredient[], places: Places, used: typeof used, contents?: boolean, label?: string, timeout: ReturnType<typeof setTimeout>} | undefined;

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

const push = (step: Step) => {
    recipe_history.undo = [...recipe_history.undo, step].slice(-MAX);
    recipe_history.redo = [];
};

/** The options of an ingredient that the user can edit, and are not the same. */
function edited_keys(before: Ingredient, after: Ingredient): string[] {
    const not_edited = [...COMMON, LAYOUT, ...USED[after.operation] ?? []];
    return [...new Set([...Object.keys(before.options), ...Object.keys(after.options)])]
        .filter(key => !not_edited.includes(key) && !same(before.options[key], after.options[key]));
}

/** What was written goes on, or begins, if the user did it. */
function go_on_writing(before: Ingredient[], by: typeof used) {
    const was = before.find(({id}) => id === by?.id), is = known.find(({id}) => id === by?.id);
    const keys = was && is && was.options !== is.options && !ui.readonly_ingredients ? edited_keys(was, is) : [];
    if (keys.length === 0) {
        return;
    }
    if (visit?.id !== by.id || visit.field !== by.field) {
        end_visit();
        visit = {field: by.field, id: by.id, options: was.options, keys: new Set()};
        recipe_history.writing = true;
        recipe_history.redo = [];
    }
    keys.forEach(key => visit.keys.add(key));
}

/** What was written is a step, if it is not as before. */
function end_visit() {
    if (visit === undefined) {
        return;
    }
    const {id, options, keys, input} = visit;
    visit = undefined;
    recipe_history.writing = false;
    const ids = ids_of(known), here = {before: places(), after: places()};
    if (input) {
        const after = input_now();
        if (!same(input, after)) {
            push({label: 'edited Input', before: ids, after: ids, changed: new Map(), places: here, contents: true, input: {before: input, after}});
        }
        return;
    }
    const index = ids.indexOf(id), after = known[index];
    if (after === undefined) {
        return;
    }
    const before = {...after, options: {...after.options} as Record<string, unknown>};
    for (const key of keys) {
        if (key in options) {
            before.options[key] = options[key];
        } else {
            delete before.options[key];
        }
    }
    if (edited_keys(before as Ingredient, after).length > 0) {
        push({label: `edited #${index + 1}. ${after.operation}`, before: ids, after: ids,
            changed: new Map([[id, {before: before as Ingredient, after}]]), places: here, contents: true});
    }
}

/** What the user does in the page: every change of the recipe is of the field in use. */
export function watch_field(event: Event) {
    const target = event.target instanceof Element ? event.target : undefined;
    const field = target?.closest('.cm-editor, input, textarea, select, button, [contenteditable="true"]') ?? target;
    if (field !== used?.field) {
        used = field && {field, id: ingredient_around(field)};
    }
    if (event.type === 'focusout') {
        setTimeout(leave_field);    // the editor gives what was just typed
    } else if (visit && visit.field !== field) {
        leave_field();
    }
}

function leave_field() {
    if (!visit?.field?.contains(document.activeElement)) {      // it still has the focus if the window has lost it
        end_step();
        if (!visit?.field?.contains(document.activeElement)) {
            end_visit();
        }
    }
}

/** For a change of the input that is made by the user. */
export function edit_input(change: () => void) {
    end_step();
    const before = input_now();
    change();
    if (ui.readonly_ingredients || same(before, input_now())) {
        return;
    }
    if (visit?.input === undefined || visit.field !== used?.field) {
        end_visit_before(before);
        visit = {field: used?.field, keys: new Set(), input: before};
        recipe_history.writing = true;
        recipe_history.redo = [];
    }
}

/** Removes the input: a step by itself, with a notice to undo it. */
export function clear_input() {
    end_step();
    end_visit();
    const before = input_now(), ids = ids_of(known), here = places();
    if (before.text === '') {
        return;
    }
    ui.recipe_input = '';
    if (!ui.readonly_ingredients) {
        push({label: 'cleared Input', before: ids, after: ids, changed: new Map(), places: {before: here, after: here}, contents: true,
            input: {before, after: input_now()}});
        recipe_history.notice = 'Cleared Input';
    }
}

/** The input has already changed again. */
function end_visit_before(input: Input) {
    if (visit?.input) {
        const now = input_now();
        [ui.recipe_input, ui.encode_input] = [input.text, input.encode];
        end_visit();
        [ui.recipe_input, ui.encode_input] = [now.text, now.encode];
    } else {
        end_visit();
    }
}

function take_step(contents = false): Step | undefined {
    if (pending === undefined) {
        return undefined;
    }
    const {before, places, timeout, label} = pending;
    contents ||= pending.contents ?? false;
    clearTimeout(timeout);
    pending = undefined;
    known = copy(get(recipe) as Ingredient[]);
    const step = compare(before, known, places, contents);
    return step && label ? {...step, label} : step;
}

/** Ends the step, if something changed. */
export function end_step() {
    if (pending === undefined) {
        return;
    }
    const {before, used: by} = pending;
    const step = take_step();
    if (step === undefined) {
        go_on_writing(before, by);
    } else {
        const now = known;
        known = before;     // what was written comes first
        end_visit();
        known = now;
        push(step);
        recipe_history.notice = step.after.length < step.before.length || step.contents ? capital(step.label) : undefined;
    }
}

/** What was written until now is a step, also if the user has not left the field. */
export function finish_writing() {
    end_step();
    end_visit();
}

/** The step that has just begun is also of what is written in the ingredients: call it after the first change. */
export function include_contents() {
    if (pending) {
        pending.contents = true;
    }
}

/** What the step that has just begun does, if it is not clear from the recipe before and after: call it after the first change. */
export function name_step(label: string) {
    if (pending) {
        pending.label = label;
    }
}

/** The recipe is another one. */
export function forget_history() {
    take_step();
    visit = used = undefined;
    recipe_history.writing = false;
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

/** Undoes the last step, or does it again. `invalidate` is called with the first ingredient to run. Returns the ingredient that
 * changed, if it is one and still there, or the input. */
export function go_back(invalidate: (index: number) => void, again = false): string | undefined {
    end_step();
    end_visit();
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
    if (step.input) {
        const {text, encode} = again ? step.input.after : step.input.before;
        [ui.recipe_input, ui.encode_input] = [text, encode];
        recipe_history[from] = recipe_history[from].slice(0, -1);
        recipe_history[to] = [...recipe_history[to], step];
        recipe_history.notice = `${again ? 'Done again' : 'Undone'}: ${step.label}`;
        return 'input';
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
    const [id] = step.changed.size === 1 ? step.changed.keys() : [];
    return result.some(ingredient => ingredient.id === id) ? id : undefined;
}

/** Whether the keys to undo are for the recipe: not in a field, that has its own undo, nor in a window. The question of
 * an assistant is a field with the focus after its changes to the recipe: if it is empty, there is nothing else to undo. */
export function undo_is_for_recipe(): boolean {
    const element = document.activeElement as HTMLElement | null;
    const in_field = element?.isContentEditable || element?.matches('textarea, iframe, ' +
        'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"])');
    const nothing_written = element?.matches('textarea[data-undo-recipe]') && (element as HTMLTextAreaElement).value === '';
    return (!in_field || nothing_written) && !ui.readonly_ingredients && !document.querySelector('dialog[open]') && !document.body.classList.contains('dragging');
}

// before the page, that moves the panels of the ingredients that are removed
recipe.subscribe(() => {
    pending ??= {before: known, places: places(), used, timeout: setTimeout(end_step)};
});
forget_history();
