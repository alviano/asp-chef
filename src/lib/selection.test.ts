import { expect, it } from 'vitest';
import { jump_is_complete, jump_target, type_jump } from './selection.svelte';

const typed = (keys: string[]) => keys.reduce((text, key) => type_jump(text, key) ?? 'no', '');

it.each([
    [['1', '2'], '12'], [['+', '3'], '+3'], [['+', '-', '3'], '-3'], [['1', '0'], '10'], [['1', 'Backspace', '2'], '2'],
    [['0'], 'no'], [['+', '0'], 'no'], [['3', '+'], 'no'], [['x'], 'no'], [['Backspace'], 'no'],
])('%j is %s', (keys, text) => {
    expect(typed(keys)).toBe(text);
});

it.each([
    ['7', 2, 9, 6], ['+3', 2, 9, 5], ['-2', 2, 9, 0], ['12', 2, 9, 8], ['-5', 2, 9, 0], ['+50', 2, 9, 8],
    ['+', 2, 9, undefined], ['', 2, 9, undefined], ['1', 0, 0, undefined],
])('%s from %i, of %i: %s', (text, from, length, target) => {
    expect(jump_target(text, from, length)).toBe(target);
});

it('waits only for digits that can be there', () => {
    expect(['1', '2', '+1', '-2', '+'].map(text => jump_is_complete(text, 12))).toEqual([false, true, false, true, false]);
    expect(jump_is_complete('1', 9)).toBe(true);
});
