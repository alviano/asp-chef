import { expect, it } from 'vitest';
import { ClingoFailure } from './core/clingo_errors';
import { has_gap, is_written, show_errors, shown_errors, summary_of } from './ingredient_errors.svelte';

it('says where the error is and what it is, in one line', () => {
    expect(summary_of(new ClingoFailure('Line 2, column 8:\n    c :- d e.\n           ^\nerror: syntax error\nHint: x', ''))).toBe('Line 2: syntax error');
    expect(summary_of('#1. Encode, line 3, column 1:\n    c\nerror: no')).toBe('#1. Encode, line 3: no');
    expect(summary_of('Error: Expecting 1 models, found 0')).toBe('Error: Expecting 1 models, found 0');
    expect(summary_of('')).toBe('Error');
});

it('keeps an error until the next result', () => {
    show_errors('a', 'wrong', [], false);
    expect(shown_errors.a).toMatchObject({ error: 'wrong', quiet: false, old: false });
    show_errors('a', undefined, [], false);
    expect(shown_errors.a).toMatchObject({ error: 'wrong', old: true });
    show_errors('a', undefined, [], true);
    expect(shown_errors.a).toBeUndefined();
});

it('is quiet for an ingredient in use, until the user opens it', () => {
    show_errors('b', 'before', [], false);
    is_written('b');
    show_errors('b', 'after', [], false);
    expect(shown_errors.b!.quiet).toBe(false);      // it was already open
    show_errors('b', undefined, [], true);
    show_errors('b', 'new', [], false);
    expect(shown_errors.b!.quiet).toBe(true);
    shown_errors.b!.quiet = false;
    show_errors('b', 'newer', [], false);
    expect(shown_errors.b).toMatchObject({ error: 'newer', quiet: false });
});

it('knows where the line below is missing', () => {
    const item = (operation: string, options = {}) => ({ operation, options });
    expect(has_gap([item('Nop')], 0)).toBe(true);
    expect(has_gap([item('Nop'), item('Interceptor')], 0)).toBe(false);
    expect(has_gap([], 0)).toBe(false);
});
