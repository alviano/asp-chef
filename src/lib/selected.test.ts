import {expect, test} from "vitest";
import {all_skipped, duplicated, exploded, gathered, grouped, moved, pasted, removed, renames, restores_outside, skipped, ungrouped} from "$lib/selected";

const ingredient = (id: string, operation = 'Nop', options = {}) => ({id, operation, options: {apply: true, stop: false, ...options}}) as any;
const recipe = ['a', 'b', 'c', 'd', 'e'].map(id => ingredient(id));
const with_line = [ingredient('a'), ingredient('b'), ingredient('line', 'Interceptor'), ingredient('c'), ingredient('d')];
const ids = (some: any[]) => some.map(({id}) => id).join('');

test("they move above or below another one", () => {
    expect(ids(moved(recipe, 1, 2, 0))).toBe('bcade');
    expect(ids(moved(recipe, 1, 2, 3))).toBe('adbce');
    expect(ids(moved(recipe, 1, 2, 4))).toBe('adebc');
    expect(ids(moved(recipe, 3, 3, 1))).toBe('adbce');
});

test("one of them is dragged, and the others go with it", () => {
    const order = (text: string) => [...text].map(id => ingredient(id));
    expect(ids(gathered(order('acdbe'), ['b', 'c'], 'b'))).toBe('adbce');
    expect(ids(gathered(order('cabde'), ['b', 'c'], 'c'))).toBe('bcade');
    expect(ids(gathered(order('abdec'), ['b', 'c'], 'c'))).toBe('adebc');
    expect(ids(gathered(order('acbde'), ['b', 'c'], 'b'))).toBe('abcde');       // between them: nothing changes
});

test("the line of new ingredients is not removed, skipped or copied with them", () => {
    expect(ids(removed(with_line, 1, 3))).toBe('alined');
    const once = skipped(with_line, 1, 3);
    expect(once.map(({options}) => options.apply)).toEqual([true, false, true, false, true]);
    expect(all_skipped(once, 1, 3)).toBe(true);
    expect(skipped(once, 1, 3).map(({options}) => options.apply)).toEqual([true, true, true, true, true]);
    expect(skipped(once, 0, 3).map(({options}) => options.apply)).toEqual([false, false, true, false, true]);     // some were skipped
    expect(with_line[1].options.apply).toBe(true);
    let next = 0;
    expect(ids(duplicated(with_line, 1, 3, () => `${++next}`))).toBe('ablinec12d');
});

test("a copy of Restore uses the copy of its Store", () => {
    const stored = [ingredient('s'), ingredient('t', 'Store'), ingredient('r', 'Restore', {store: 't'}), ingredient('q', 'Restore', {store: 's'})];
    let next = 0;
    const copies = duplicated(stored, 1, 3, () => `${++next}`).slice(4);
    expect(copies.map(({options}) => options.store)).toEqual([undefined, '1', 's']);
    expect(restores_outside(stored, 0, 1)).toEqual([2]);
    expect(restores_outside(stored, 1, 3)).toEqual([]);
});

test("what is pasted keeps its ids, if they are free", () => {
    let next = 0;
    const new_id = () => `${++next}`;
    expect(ids(pasted(with_line, 1, [ingredient('b'), ingredient('line2', 'Interceptor'), ingredient('x'), ingredient('x')], new_id))).toBe('a1x2blinecd');
    const stored = [ingredient('t', 'Store'), ingredient('r', 'Restore', {store: 't'})];
    expect(pasted(recipe, 5, stored, new_id)[6].options.store).toBe('t');
    expect(pasted(stored, 2, stored, new_id)[3].options.store).toBe('3');
});

test("an ingredient Recipe is ungrouped, and does the same", () => {
    const group = (options = {}) => [ingredient('a'), ingredient('G', 'Recipe', options), ingredient('z')];
    const states = (some: any[]) => some.map(({id, options}) => `${id}${options.apply ? '' : '-'}${options.stop ? '!' : ''}`).join(' ');
    const inside = [ingredient('b'), ingredient('c', 'Nop', {stop: true}), ingredient('d')];
    const result = (options: any, parts = inside) => states(ungrouped(group(options), 1, parts, () => 'new'));
    expect(result({}, [ingredient('b'), ingredient('a')])).toBe('a b new z');
    expect(result({})).toBe('a b c d- z');              // d was not run, and z was
    expect(result({stop: true})).toBe('a b c! d z');
    expect(result({stop: true}, [ingredient('b'), ingredient('c')])).toBe('a b c! z');
    expect(result({apply: false})).toBe('a b- c- d- z');
    const kept = (options: any) => states(exploded(group(options), 1, inside, () => 'new'));
    expect(kept({})).toBe('a G- b c d- z');
    expect(kept({stop: true})).toBe('a G- b c! d z');
    expect(kept({apply: false})).toBe('a G- b c d- z');         // to work on them
    expect(ids(exploded(group(), 1, [ingredient('G'), ingredient('a')], () => 'new'))).toBe('aGnewnewz');
    expect(ungrouped(group({on_error: 'continue'}), 1, inside, () => 'new').map(({options}) => options.on_error)).toEqual([undefined, 'continue', 'continue', 'continue', undefined]);
    expect([[], [['p', '']], [['p', 'p']], [['p', 'q']]].map(predicate_mapping => renames(ingredient('G', 'Recipe', {predicate_mapping})))).toEqual([false, false, false, true]);
});

test("a group is in their place, and the recipe still stops there", () => {
    let inside: any[];
    const group = (some: any[], first: number, last: number) => grouped(some, first, last, ingredient('G', 'Recipe'), (parts) => { inside = parts; return 'url'; });
    const result = group(with_line, 1, 3);
    expect(ids(result)).toBe('aGlined');
    expect([ids(inside), result[1].options.url, result[1].options.stop]).toEqual(['bc', 'url', false]);
    const stops = (id: string) => recipe.map(one => one.id === id ? ingredient(id, 'Nop', {stop: true}) : one);
    expect(group(stops('b'), 1, 2)[1].options.stop).toBe(true);
    expect(inside.map(({options}) => options.stop)).toEqual([true, false]);
    expect(group(stops('c'), 1, 2)[1].options.stop).toBe(true);
    expect(inside.map(({options}) => options.stop)).toEqual([false, false]);
    const at_line = with_line.map(one => one.id === 'line' ? ingredient('line', 'Interceptor', {stop: true}) : one);
    expect(group(at_line, 1, 3).map(({options}) => options.stop)).toEqual([false, true, false, false]);
    expect(inside.map(({options}) => options.stop)).toEqual([true, false]);
    expect(group(at_line, 2, 4).map(({options}) => options.stop)).toEqual([false, true, false, false]);     // above the group
});
