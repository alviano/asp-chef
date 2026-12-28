import {describe, expect, it} from 'vitest';
import {Base64} from 'js-base64';
import {apply} from './ListGitHub.logic';
import {models, strings, test_context} from '$lib/core/testing';

const API = 'https://api.github.com/repos/user/repo/contents/folder?ref=main';
const CDN = 'https://cdn.jsdelivr.net/gh/user/repo@main/folder/';
const FILES = ['a.lp', 'b.lp'].map(file => `https://github.com/user/repo/blob/main/folder/${file}`);

function run(answers: Record<string, Response>) {
    const context = test_context({
        fetch: async (url) => answers[url] ?? new Response(`Couldn't find ${url}`, {status: 404}),
    });
    const options = {predicate: 'file', url: 'https://github.com/user/repo/tree/main/folder', filter: 'lp$'};
    return apply(models(['x']), options, context).then(output => ({output: strings(output), errors: context.errors.map(String)}));
}

describe('List GitHub', () => {
    const expected = (urls: string[]) => [['x', ...urls.map(url => `file("${Base64.encode(url)}")`)]];

    it('lists the files of a folder', async () => {
        const list = [...FILES, 'https://github.com/user/repo/blob/main/folder/c.txt'].map(html_url => ({html_url}));
        expect(await run({[API]: Response.json(list)})).toEqual({output: expected(FILES), errors: []});
    });

    it('gives the files from jsDelivr, when the API of GitHub refuses', async () => {
        const html = `<html>
            <a href="/gh/user/repo@main/" rel="nofollow">..</a>
            <a rel="nofollow" href="/gh/user/repo@main/folder/a.lp">a.lp</a>
            <a rel="nofollow" href="/gh/user/repo@main/folder/b.lp">b.lp</a>
            <a rel="nofollow" href="/gh/user/repo@main/folder/c.txt">c.txt</a>
        </html>`;
        expect(await run({[API]: Response.json({message: 'limit'}, {status: 403}), [CDN]: new Response(html)}))
            .toEqual({output: expected([`${CDN}a.lp`, `${CDN}b.lp`]), errors: []});
    });

    it('reports both errors when nobody answers', async () => {
        const {errors} = await run({[API]: Response.json({message: 'limit'}, {status: 403})});
        expect(errors.join()).toContain('limit');
        expect(errors.join()).toContain('jsDelivr returned 404');
    });
});
