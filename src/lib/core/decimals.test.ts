import { describe, expect, it } from 'vitest';
import { parse_atom } from './atoms';

describe('numbers in atoms', () => {
    it.each([
        ['p(1.0)', 1], ['p(-0.25)', -0.25], ['p(1)', 1], ['p(-7)', -7], ['p(0.1234567890123456789)', Number('0.1234567890123456789')],
        ['p(123456789012345678901234567890)', Number('123456789012345678901234567890')],
    ])('%s', (atom, number) => {
        const { str, terms } = parse_atom(atom);
        expect(str).toBe(atom);
        expect(terms![0].number).toBe(number);
    });
    it('of the empty decimal are refused', () => expect(() => parse_atom('p(1.)')).toThrow());
    it('are terms, too', () => expect(parse_atom('2.50')).toEqual({ number: 2.5, str: '2.50' }));
});
