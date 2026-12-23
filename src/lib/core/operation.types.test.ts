import {describe, expect, it} from 'vitest';
import {Option, type Options} from '$lib/core/operation';
import {options_of} from '$lib/core/testing';

// The types of options, inferred from their defaults: the assignments below are checked by `npm run check`
// (a wrong type is an error; @ts-expect-error marks the ones that must be errors).
const defaults = {
    text: Option('', "a string", "string"),
    flag: Option(false, "a boolean", "boolean"),
    count: Option(0, "a number", "number"),
    names: Option([], "a list of strings", "string[]"),
    pairs: Option<[string, string][]>([], "a list of pairs", "pairs"),
    policy: Option<RequestCache>('default', "a union", "policy"),
    group: {inner: Option(1, "nested", "number")},
};
type O = Options<typeof defaults>;

const ok: O = {text: 'x', flag: true, count: 2, names: ['a'], pairs: [['a', 'b']], policy: 'reload', group: {inner: 3}};
// @ts-expect-error a literal default is widened, but keeps its type
const wrong_text: O['text'] = 1;
// @ts-expect-error [] is a list of strings
const wrong_names: O['names'] = [1];
// @ts-expect-error a union given as type is kept
const wrong_policy: O['policy'] = 'nonsense';
// @ts-expect-error nested groups are typed too
const wrong_group: O['group'] = {inner: 'x'};

describe('Options', () => {
    it('are the defaults, with the given values', () => {
        expect(options_of(defaults, {text: 'x'})).toEqual({
            text: 'x', flag: false, count: 0, names: [], pairs: [], policy: 'default', group: {inner: 1},
        });
        expect([ok, wrong_text, wrong_names, wrong_policy, wrong_group]).toHaveLength(5);
    });
});
