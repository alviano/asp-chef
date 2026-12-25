// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Base64 } from 'js-base64';
import { node_clingo_run } from '$lib/node/runner';
import { ClingoCalls } from './clingo';
import { parse_atoms } from './atoms';
import { expand_mustache_queries } from './mustache';

let clingo: ClingoCalls;
beforeAll(async () => { clingo = new ClingoCalls(await node_clingo_run()); }, 60000);

async function expand(message: string, atoms: string[] = []) {
    const notify = vi.fn();
    const res = await expand_mustache_queries(clingo, notify, parse_atoms(atoms), message, 1);
    expect(notify).not.toHaveBeenCalled();
    return res;
}

describe('f-strings', () => {
    it.each([['${X}% done', '50% done'], ['${X}%% done', '50% done'], ['100%, %d and ${X:%03d}', '100%, %d and 050']])('%s', async (text, expected) => {
        expect(await expand(`{{= {{f"${text}"}} : x(X) }}`, ['x(50)'])).toBe(expected);
    });
});

describe('json', () => {
    const json = (value: unknown, path: string, more = '') =>
        expand(`{{= json(B, "${path}"${more}) : b(B) }}`, [`b("${Base64.encode(JSON.stringify(value))}")`]);

    it('gives all the matches, and the elements of arrays', async () => {
        const data = { items: [{ n: 1 }, { n: 2 }], list: [3, 4] };
        expect(await json(data, '$.items[*].n')).toBe('1\n2');
        expect(await json(data, '$.list')).toBe('3\n4');
        expect(await json(data, '$.items[0]')).toBe('{"n":1}');
        expect(await json(data, '$.missing')).toBe('');
    });

    it('gives valid facts', async () => {
        const facts = await json(['Upper', 'lower', 'two words', 'f(1)', 5, 1.5, 'a "b" \\'], '$', ', p');
        expect(facts.split('\n')).toEqual(['p("Upper").', 'p(lower).', 'p("two words").', 'p(f(1)).', 'p(5).', 'p("1.5").', 'p("a \\"b\\" \\\\").']);
        expect((await clingo.search_models(facts, 1, true))[0]).toHaveLength(7);
    });
});
