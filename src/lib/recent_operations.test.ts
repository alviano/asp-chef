import { beforeEach, expect, it } from 'vitest';
import { settings } from '$lib/state.svelte';
import { remember_operation, valid_recent } from './recent_operations';

beforeEach(() => { settings.recent_operations = []; });

it('keeps the last five operations, once each, the last one first', () => {
    for (const operation of ['A', 'B', 'A', 'C', 'D', 'Interceptor', 'E', 'F']) {
        remember_operation(operation);
    }
    expect(settings.recent_operations).toEqual(['F', 'E', 'D', 'C', 'A']);
});

it('ignores what is not a list of names', () => {
    expect(valid_recent({})).toEqual([]);
    expect(valid_recent('A')).toEqual([]);
    expect(valid_recent(['A', 1, null, 'A', 'B'])).toEqual(['A', 'B']);
});
