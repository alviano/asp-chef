import {expect, it} from 'vitest';
import {context_start, options_problem} from './mcp_context';

it('the context starts after what was outside of it', () => {
    const outside = new Set(['a', 'b']);
    expect(context_start(['a', 'b', 'c', 'mcp'], 3, outside)).toBe(2);
    expect(context_start(['a', 'b', 'mcp'], 2, outside)).toBe(2);       // nothing is left in the context
    expect(context_start(['a', 'new', 'c', 'mcp'], 3, outside)).toBe(1);    // the user removed b
    expect(context_start(['c', 'mcp', 'a'], 1, outside)).toBe(0);
    expect(context_start(['c', 'mcp'], 1, new Set())).toBe(0);
});

it('the options written by a model are checked', () => {
    const defaults = {apply: true, height: 100, pattern: '', list: [] as string[]};
    const check = (options: unknown, current = {}) => options_problem('Filter', options, defaults, current);
    expect(check(undefined)).toBeUndefined();
    expect(check({apply: false, height: '200', pattern: 'x', list: ['a'], on_error: 'continue'})).toBeUndefined();
    expect(check({regex: 'x'})).toBe('Filter has no option "regex". Its options are: apply, height, pattern, list');
    expect(check({old: 1}, {old: 2})).toBeUndefined();
    expect(check({toString: 1})).toContain('no option "toString"');
    expect(check({apply: 'no', height: 'tall', pattern: {a: 1}})).toMatch(/"apply".*boolean; .*"height".*number; .*"pattern".*string/);
    expect(check({list: 'a'})).toContain('"list" of Filter must be a list');
    expect(check('x')).toContain('must be an object');
    expect(check([1])).toContain('must be an object');
});
