import {describe, expect, it} from 'vitest';
import {Base64} from 'js-base64';
import {apply, default_extra_options} from './ToZeroSimplificationVersion.logic';
import {models, options_of, strings, test_context} from '$lib/core/testing';

// the server of dumbo: records the requests, answers with a program
function server() {
    const requests: unknown[] = [];
    const context = test_context({
        fetch: async (_url, init) => {
            requests.push(JSON.parse(String(init?.body)));
            return new Response(JSON.stringify({program: 'q.'}));
        },
    });
    return {requests, context};
}

describe('@dumbo/To Zero Simplification Version', () => {
    const program = `__program__("${Base64.encode('p :- q.')}")`;

    it('sends the extra atoms of the option, one per fact', async () => {
        const {requests, context} = server();
        const output = await apply(models([program]), options_of(default_extra_options, {extra_atoms: 'a(1). b(X,"x.y").\nc.'}), context);
        expect(requests).toEqual([{program: 'p :- q.', extra_atoms: ['a(1)', 'b(X,"x.y")', 'c']}]);
        expect(strings(output)).toEqual([[`__program__("${Base64.encode('q.')}")`]]);
    });

    it('sends the atoms of the extra atoms predicate, echoed if asked', async () => {
        const {requests, context} = server();
        const input = models([program, 'extra(a(1))', 'other']);
        const options = options_of(default_extra_options, {extra_atoms_predicate: 'extra', echo_extra_atoms_predicate: true});
        const output = await apply(input, options, context);
        expect(requests).toEqual([{program: 'p :- q.', extra_atoms: ['a(1)']}]);
        expect(strings(output)).toEqual([['extra(a(1))', 'other', `__program__("${Base64.encode('q.')}")`]]);
    });
});
