import { describe, expect, it } from 'vitest';
import { in_context, insertion_index, is_local_server, removal_count } from './mcp_context';

const NOT_INDEXES = [-1, 1.5, NaN, '1', null, undefined];

describe('The context of @LLMs/MCP AI Assistant', () => {
    it('contains its ingredients only', () => {
        expect([0, 2, 3].map(index => in_context(index, 3))).toEqual([true, true, false]);
        expect(NOT_INDEXES.some(index => in_context(index, 3))).toBe(false);
    });

    it('is where ingredients are added, by default at the end', () => {
        expect([0, 3, 9, undefined, null].map(index => insertion_index(index, 3))).toEqual([0, 3, 3, 3, 3]);
        expect([-1, 1.5, '1'].map(index => insertion_index(index, 3))).toEqual([null, null, null]);
    });

    it('is where ingredients are removed: 0 is for all those up to its end', () => {
        expect([0, undefined, null, 1, 9].map(how_many => removal_count(1, how_many, 3))).toEqual([2, 2, 2, 1, 2]);
        expect([-1, 1.5, '1'].map(how_many => removal_count(1, how_many, 3))).toEqual([null, null, null]);
        expect([...NOT_INDEXES, 3].map(index => removal_count(index, 1, 3))).toEqual(Array(7).fill(null));
        expect(removal_count(0, 0, 0)).toBeNull();
    });
});

describe('The server of @LLMs/MCP AI Assistant', () => {
    it.each(['http://localhost:8100', 'https://localhost', 'http://127.0.0.1:8100', 'http://[::1]:8100'])('%s is local', (url) => {
        expect(is_local_server(url)).toBe(true);
    });

    it.each(['https://evil.example', 'http://localhost.evil.example', 'http://localhost:8100@evil.example', 'http://127.0.0.1.evil.example',
        'http://192.168.1.2:8100', '/path', ''])('%s is not', (url) => {
        expect(is_local_server(url)).toBe(false);
    });
});
