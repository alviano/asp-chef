import {describe, expect, it} from 'vitest';
import {Base64} from 'js-base64';
import {apply, default_extra_options, fingerprint, store_answers, stored_answers} from './SurveyJS.logic';
import {models, options_of, strings, test_context} from '$lib/core/testing';

const survey = (configuration: string) => `__survey__("${Base64.encode(configuration)}")`;
const output = (answers: unknown) => `__output__("${Base64.encode(JSON.stringify(answers))}")`;
const context = () => test_context({expand_mustache_queries: async (part, message) => message.replace('{{N}}', String(part.length))});
const run = async (input: ReturnType<typeof models>, options: object, ctx = context()) =>
    strings(await apply(input, options_of(default_extra_options, options), ctx));

describe('SurveyJS', () => {
    it('gives the answers of each survey', async () => {
        const input = models([survey('{}'), 'a', survey('{ }')], ['b']);
        expect(await run(input, {data: [[{q: 'è"'}, {q: 2}]]})).toEqual([['a', output({q: 'è"'}), output({q: 2})], ['b']]);
        expect(await run(input, {data: [[null, {q: 2}]]})).toEqual([['a', output({q: 2})], ['b']]);
        expect(await run(input, {data: [[{q: 1}]], output_predicate: ''})).toEqual([['a'], ['b']]);
    });

    it('gives nothing after Clear, also in recipes where it stored a list', async () => {
        const options = options_of(default_extra_options, {});
        store_answers(options, 0, 0, {q: 1}, null);
        store_answers(options, 0, 0, null, null);
        expect(await run(models([survey('{}')]), options)).toEqual([[]]);
        expect(await run(models([survey('{}')]), {data: [[[]]]})).toEqual([[]]);
    });

    it('takes the answers to a later model first', async () => {
        const options = options_of(default_extra_options, {});
        store_answers(options, 1, 1, {q: 1}, 'x');
        expect(options).toMatchObject({data: [[], [null, {q: 1}]], surveys: [[], [null, 'x']]});
        expect(default_extra_options.data.default).toEqual([]);
        expect(stored_answers(options, 1, 1)).toEqual({answers: {q: 1}, survey: 'x'});
        const holes = [];
        holes[1] = [{q: 1}];
        expect(await run(models([survey('{}')], [survey('{}')]), {data: holes})).toEqual([[], [output({q: 1})]]);
    });

    it('ignores the answers to another survey', async () => {
        const options = {data: [[{q: 1}]], surveys: [[fingerprint('{n: 2}')]]};
        expect(await run(models([survey('{n: {{N}}}'), 'a']), options)).toEqual([['a', output({q: 1})]]);
        expect(await run(models([survey('{n: {{N}}}')]), options)).toEqual([[]]);
    });

    it('reports a query that fails', async () => {
        const ctx = test_context({expand_mustache_queries: async () => { throw new Error('bad query'); }});
        expect(await run(models([survey('{}'), 'a']), {data: [[{q: 1}]], surveys: [['x']]}, ctx)).toEqual([['a']]);
        expect(ctx.errors.map(String)).toEqual(['Error: bad query']);
    });
});
