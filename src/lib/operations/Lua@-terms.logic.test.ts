import {describe, expect, it} from 'vitest';
import {Base64} from 'js-base64';
import {apply, default_extra_options} from './Lua@-terms.logic';
import {get_defaults} from '$lib/core/operation';
import {explained} from '$lib/core/clingo_errors';
import {models, no_clingo, strings, test_context} from '$lib/core/testing';

async function run(content: string) {
    const clingo = {...no_clingo, search_model: async (program: string) => program.split(/(?<=\.)(?=__base64__)/).map(atom => atom.replace(/\.$/, ''))};
    const context = test_context({clingo});
    const output = await apply(models(['a']), {...get_defaults(default_extra_options), content}, context);
    const errors = context.errors.map(error => (explained(error, () => [{name: '', text: content}]) as Error).message);
    return {output, errors};
}

describe('Lua @-terms', () => {
    it('encodes the code as a script', async () => {
        const {output, errors} = await run('function f() return 1 end');
        expect(errors).toEqual([]);
        const [[, atom]] = strings(output);
        expect(Base64.decode(atom.split('"')[1])).toBe('#script (lua)\n\nfunction f() return 1 end\n\n#end.');
    });

    it.each(['function f()\n  return "#end."\nend', 'function f()\n  return 1 -- #end\nend', 'x = 1\n#end.'])(
        'refuses the end of the script in the code: %s', async (content) => {
            const {errors} = await run(content);
            expect(errors).toHaveLength(1);
            expect(errors[0]).toMatch(/^Line 2, column \d+:\n.*#end.*\n *\^{4}\n.*ends the script/);
        });

    it('accepts more scripts', async () => {
        expect((await run('x = 1\n#end.\na.\n#script (lua)\ny = 1')).errors).toEqual([]);
    });
});
