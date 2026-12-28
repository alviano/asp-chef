// @vitest-environment node
// @expr and @exprf with the real clingo: decimals, and real("1.5") as in version 1
import { beforeAll, describe, expect, it } from 'vitest';
import { lua_lib } from './helpers';
import { node_clingo_run, type NodeClingoRun } from '$lib/node/runner';

let clingo_run: NodeClingoRun;
beforeAll(async () => { clingo_run = await node_clingo_run(); }, 60000);

async function evaluate(rules: string) {
    const result: any = await clingo_run(`${lua_lib()}\n${rules}`, 1, []);
    return result.Result === 'ERROR' ? result.Error : result.Call[0].Witnesses[0].Value.join(' ');
}

describe('@string', () => {
    it.each([
        ['@string_concat(0.1234567890123456789, "a", 2.0)', '"0.1234567890123456789a2.0"'], ['@string_join(", ", 1234567890123456.5, -1, x)', '"1234567890123456.5, -1, x"'],
        ['@string_concat(12345678901234567890)', '"12345678901234567890"'], ['@string_concat("a", real("1.50"))', '"a1.5"'],
        ['@string_format("%s %% %.2f %5d|%-4s|", 0.1234567890123456789, 1.5, 7, b)', '"0.1234567890123456789 % 1.50     7|b   |"'],
        ['@string_format("%s %s", "x", real("1.50"))', '"x 1.5"'], ['@exprf("%s == 0.5", 0.5)', 'true'], ['@exprf_string("%s", 0.1234567890123456789)', '"0.1234567890123456789"'],
        ['@string_format("%x %q", 255, "a")', '"ff \\"a\\""'],
    ])('%s is %s', async (term, value) => expect(await evaluate(`a(${term}).`)).toBe(`a(${value})`));

    it('reports a missing argument', async () => expect(await evaluate('a(@string_format("%d")).')).toContain('no value'));
});

describe('@expr', () => {
    it.each([
        // no decimal in the arguments: integers are integers, the others are decimals
        ['@expr("1/4")', '0.25'], ['@expr("-1/4")', '-0.25'], ['@expr("6/2")', '3'], ['@expr("10 // 3")', '3'], ['@expr("-0.0")', '0'],
        ['@expr("0.1+0.2")', '0.3'], ['@expr("1/3")', '0.333333333333333'], ['@expr("4.35*100")', '435.0'], ['@exprf("%.2f", 1.239)', '1.24'],
        ['@expr("1.5e-7*3")', '0.00000045'], ['@expr("1e-40")', '0.0'], ['@expr("-1e-20/3")', '-0.000000000000000000003333333333'],
        ['@expr("12345678901234.5*1")', '12345678901234.5'], ['@expr("1e15+0.3")', '1000000000000000.0'], ['@expr("-1e15-0.3")', '-1000000000000000.0'],
        ['@expr("1e20")', '100000000000000000000'], ['@expr("2^70")', '1180591620717411303424'],
        // with a decimal: decimals, unless the expression makes an integer
        ['@expr(21.5, "*2")', '43.0'], ['@expr(1.5, "-", 1.5)', '0.0'], ['@exprf("%s*2", 1.5)', '3.0'], ['@expr("math.floor(", 21.5, ")")', '21'],
        ['@expr(21.5, "> 20")', 'true'], ['@expr(1.0, "== 1")', 'true'],
        // with real("..."), as in version 1
        ['@expr(real("21.5"), "/2")', 'real("10.75")'], ['@expr(real("21.5"), "*2")', '43'], ['@exprf("%f/2", real("21.5"))', 'real("10.75")'],
        ['@expr(real("21.5"), "> 25")', 'false'], ['@expr(real("21.5"), "+", 1.25)', 'real("22.75")'], ['@expr(real("1e20"), "*1")', 'real("1e+20")'],
        // a negative number after a minus is not a comment of Lua
        ['@expr("2-", -1)', '3'], ['@expr("2 -", -1.5)', '3.5'], ['@expr(-1, "-", -1)', '0'], ['@expr("2-", real("-1.5"))', 'real("3.5")'],
        // no number
        ['@expr("1/0")', 'real("inf")'], ['@expr("string.upper(\'a\')")', '"A"'], ['@expr_string(0.1234567890123456789, "+", 2)', '"0.1234567890123456789+2"'],
    ])('%s is %s', async (term, value) => expect(await evaluate(`a(${term}).`)).toBe(`a(${value})`));

    it('gives numbers that rules compare and sum', async () => {
        expect(await evaluate('v(10;21.5). h(@expr(V, "/2")) :- v(V). b(H) :- h(H), H > 6. s(S) :- S = #sum{H : h(H)}. #show b/1. #show s/1.'))
            .toBe('b(10.75) s(15.75)');
    });

    it('refuses integers that Lua would round', async () => {
        expect(await evaluate('a(@expr(12345678901234567890, "+1")).')).toContain('too large for Lua');
    });
});
