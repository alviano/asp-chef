// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { answer } from './prolog';

describe('the answers of Prolog', () => {
    it.each([
        ['X is 7/2.0', ['3.5']], ['X is 6/2.0', ['3.0']], ['X is 6/2', ['3']], ['X is 1.0e-9', ['0.000000001']], ['X is 2**40', ['1099511627776']],
        ['X is 1.0e30', ['1000000000000000000000000000000.0']], ['X = "a", Y = b', ['"a"', '"b"']], ['X = [1,2.5,3.0]', ['[1,2.5,3]']], ['X is inf', ['real("Infinity")']],
        ['X is 0.1+0.2', ['0.3']], ['X is 4.35*100', ['435.0']], ['X is 1/3.0', ['0.333333333333333']], ['X is 2**53-1', ['9007199254740991']],
        ['p(X)', ['1.5', '2.0', '-0.25']],
    ])('%s', async (query, terms) => expect((await answer('p(1.5). p(2.0). p(-0.25).', query)).flat().map(String)).toEqual(terms));
});
