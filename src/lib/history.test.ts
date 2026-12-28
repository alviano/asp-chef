import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { Ingredient } from '$lib/core/recipe_format';
import { ui } from '$lib/state.svelte';
import { recipe } from '$lib/stores';
import { edit_input, end_step, forget_history, go_back, include_contents, recipe_history, watch_field } from './history.svelte';

const nop = (id: string, options = {}) => ({ id, operation: 'Nop', options: { apply: true, stop: false, text: id, ...options } }) as Ingredient;
const now = () => get(recipe) as Ingredient[];
const ids = () => now().map(({ id }) => id).join('');
const invalidate = vi.fn();
const undo = () => go_back(invalidate), redo = () => go_back(invalidate, true);
const step = (change: (value: Ingredient[]) => Ingredient[]) => { recipe.set(change([...now()]) as any); end_step(); };
const edit = (index: number, options: object) => step(value => {     // in place, as Recipe.edit_operation
    value[index].options = { ...value[index].options, ...options } as any;
    return value;
});

beforeEach(() => {
    recipe.set([...'abc'].map(id => nop(id)) as any);
    forget_history();
    ui.input_after = ui.output_after = undefined;
    invalidate.mockClear();
});

it.each([
    ['remove', (r: Ingredient[]) => r.toSpliced(1, 1), 'ac', 'removed #2. Nop', 1],
    ['remove the last', (r: Ingredient[]) => r.slice(0, 2), 'ab', 'removed #3. Nop', 2],
    ['remove all', () => [], '', 'removed all ingredients', 0],
    ['add', (r: Ingredient[]) => [...r, nop('d')], 'abcd', 'added #4. Nop', 3],
    ['move', (r: Ingredient[]) => [r[1], r[2], r[0]], 'bca', 'moved #1. Nop', 0],
])('%s, undo and redo', (_, change, after, label, first) => {
    step(change);
    expect(ids()).toBe(after);
    expect(recipe_history.undo.map(({ label }) => label)).toEqual([label]);
    undo();
    expect(ids()).toBe('abc');
    expect(invalidate).toHaveBeenLastCalledWith(first);
    expect(recipe_history.undo).toEqual([]);
    redo();
    expect(ids()).toBe(after);
    undo();
    expect(ids()).toBe('abc');
    undo();     // nothing else
    expect(ids()).toBe('abc');
});

it('keeps what was written after the step', () => {
    edit(1, { apply: false });
    edit(1, { text: 'new' });
    edit(0, { text: 'new too' });
    expect(recipe_history.undo.map(({ label }) => label)).toEqual(['skipped #2. Nop']);
    undo();
    expect(now()[1].options).toMatchObject({ apply: true, text: 'new' });
    expect(now()[0].options).toMatchObject({ text: 'new too' });
    edit(1, { text: 'newer' });
    redo();
    expect(now()[1].options).toMatchObject({ apply: false, text: 'newer' });
});

it('an ingredient that was added comes back as it was when its addition was undone', () => {
    step(value => [...value, nop('d')]);
    edit(3, { text: 'written' });
    undo();
    redo();
    expect(now()[3].options).toMatchObject({ text: 'written' });
});

it('what happens in one go is one step, with the content that it changed', () => {
    recipe.set(now().map(item => item.id === 'a' ? { ...item, options: { ...item.options, text: 'bc' } } : item) as any);
    recipe.set(now().slice(0, 1) as any);
    end_step();
    expect(recipe_history.undo).toHaveLength(1);
    undo();
    expect(ids()).toBe('abc');
    expect(now()[0].options).toMatchObject({ text: 'a' });
});

it('an option that was not there is not there again, and what is only shown does not run', () => {
    edit(0, { on_error: 'continue' });
    undo();
    expect(now()[0].options).not.toHaveProperty('on_error');
    invalidate.mockClear();
    edit(0, { show: false });
    undo();
    expect(invalidate).not.toHaveBeenCalled();
});

it('a new change forgets what was undone, another recipe forgets everything', () => {
    step(value => value.slice(1));
    undo();
    step(value => value.slice(0, 1));
    expect(recipe_history.redo).toEqual([]);
    forget_history();
    undo();
    expect(ids()).toBe('a');
});

it('a panel goes back with the ingredient above it', () => {
    ui.output_after = 'b';
    const unsubscribe = recipe.subscribe(value => {
        ui.output_after = value.some(({ id }: Ingredient) => id === ui.output_after) ? ui.output_after : undefined;
    });
    step(() => []);
    expect(ui.output_after).toBeUndefined();
    undo();
    expect(ui.output_after).toBe('b');
    unsubscribe();
});

it('takes back also what is written, if it was not the user', () => {
    const value = [...now()].slice(0, 2);
    value[1].options = { ...value[1].options, text: 'assistant' } as any;
    recipe.set(value as any);
    include_contents();
    end_step();
    expect(recipe_history.notice).toBeDefined();
    undo();
    expect(ids()).toBe('abc');
    expect(now()[1].options).toMatchObject({ text: 'b' });
    redo();
    expect(ids()).toBe('ab');
    expect(now()[1].options).toMatchObject({ text: 'assistant' });
    undo();
    expect(now()[1].options).toMatchObject({ text: 'b' });
});

it('takes back only what is written', () => {
    recipe.update((value: any) => { value[1].options = { ...value[1].options, text: 'assistant' }; return value; });
    include_contents();
    end_step();
    expect(recipe_history.notice).toBe('Changed #2. Nop');
    edit(1, { text: 'mine' });      // later, in the field
    undo();
    expect(now()[1].options).toMatchObject({ text: 'b' });
    expect(invalidate).toHaveBeenLastCalledWith(1);
    redo();
    expect(now()[1].options).toMatchObject({ text: 'mine' });
});

// the elements of the page, as far as the history needs them
const page = (() => {
    const element = (index: number) => {
        const field = { closest: () => field, contains: (other: unknown) => other === field, index };
        return Object.setPrototypeOf(field, Element.prototype);
    };
    return { element };
})();

const labels = () => recipe_history.undo.map(({ label }) => label);

/** The user goes to the field. */
function enter(field: Element) {
    vi.stubGlobal('document', { activeElement: field, getElementById: () => ({ children: now().map((_, index) => ({ contains: (other: any) => other?.index === index })) }) });
    watch_field({ type: 'focusin', target: field } as unknown as Event);
}

afterEach(() => vi.unstubAllGlobals());

it('all that is written in a field is a step, when the user leaves it', () => {
    const first = page.element(0), second = page.element(1), outside = page.element(-1);
    step(value => [...value, nop('d')]);
    enter(first);
    edit(0, { text: 'o' });
    edit(0, { text: 'on' });
    edit(0, { text: 'one' });
    expect(labels()).toEqual(['added #4. Nop']);
    enter(second);
    expect(labels()).toEqual(['added #4. Nop', 'edited #1. Nop']);
    expect(recipe_history.notice).toBeUndefined();
    edit(1, { text: 'two' });
    edit(1, { text: 'b' });     // as it was
    enter(outside);
    expect(labels()).toHaveLength(2);
    undo();
    expect(now()[0].options).toMatchObject({ text: 'a' });
    expect(invalidate).toHaveBeenLastCalledWith(0);
    expect(ids()).toBe('abcd');
    redo();
    expect(now()[0].options).toMatchObject({ text: 'one' });
    undo();
    undo();
    expect(ids()).toBe('abc');
});

it('what was written comes before a change of the ingredients, and what is being written before its undo', () => {
    enter(page.element(0));
    edit(0, { text: 'one' });
    step(value => value.toSpliced(0, 1));
    expect(labels()).toEqual(['edited #1. Nop', 'removed #1. Nop']);
    undo();
    expect(now()[0].options).toMatchObject({ text: 'one' });
    undo();
    expect(now()[0].options).toMatchObject({ text: 'a' });
    enter(page.element(1));
    edit(1, { text: 'two' });
    undo();
    expect(now()[1].options).toMatchObject({ text: 'b' });
});

it('no step for what changes by itself, nor while the recipe is used', () => {
    recipe.set([{ ...nop('a', { value: 1, label: '' }), operation: 'Slider' }, nop('b', { value: 1, height: 100 })] as any);
    forget_history();
    enter(page.element(0));
    edit(0, { value: 2 });      // the slider
    edit(1, { text: 'by itself' });
    enter(page.element(1));
    edit(1, { height: 200 });
    enter(page.element(-1));
    expect(labels()).toEqual([]);
    enter(page.element(0));
    edit(0, { label: 'mine' });
    edit(0, { value: 3 });
    undo();
    expect(now()[0].options).toMatchObject({ label: '', value: 3 });
    expect(now()[1].options).toMatchObject({ text: 'by itself', height: 200 });
});

it('the input has its steps', () => {
    ui.recipe_input = 'a.';
    ui.encode_input = false;
    const editor = page.element(-1);
    enter(editor);
    edit_input(() => { ui.recipe_input = 'a. b.'; });
    edit_input(() => { ui.recipe_input = 'a. b. c.'; });
    enter(page.element(-1));
    edit_input(() => { ui.encode_input = true; });
    undo();
    expect([ui.recipe_input, ui.encode_input]).toEqual(['a. b. c.', false]);
    expect(recipe_history.notice).toBe('Undone: edited Input');
    undo();
    expect(ui.recipe_input).toBe('a.');
    redo();
    redo();
    expect([ui.recipe_input, ui.encode_input]).toEqual(['a. b. c.', true]);
});
