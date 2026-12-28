import { describe, expect, it } from 'vitest';
import { Base64 } from 'js-base64';
import { fetch_github_api, fetch_github_content, public_url_github, public_url_github_from_jsDelivr } from '$lib/core/helpers';
import { models, options_of, strings, test_context } from '$lib/core/testing';
import * as github from '$lib/operations/GitHub.logic';
import * as list_github from '$lib/operations/ListGitHub.logic';

const FILE = 'https://github.com/user/repo/blob/main/dir/a.lp';
const API_FILE = 'https://api.github.com/repos/user/repo/contents/dir/a.lp?ref=main';

/** A fetch giving the responses in order (the last one is repeated), and the requests it received. */
function server(...responses: (() => Response)[]) {
    const requests: { url: string, authorization: string | null }[] = [];
    return {
        requests,
        fetch: async (url: string, init: RequestInit = {}) => {
            requests.push({ url, authorization: new Headers(init.headers).get('authorization') });
            return responses[Math.min(requests.length, responses.length) - 1]();
        },
    };
}
const text = (content: string) => () => new Response(content, { headers: { 'content-type': 'text/plain' } });
const json = (content: unknown, status = 200) => () => Response.json(content, { status });

describe('content from GitHub', () => {
    it('sends the token to the API of GitHub', async () => {
        const { fetch, requests } = server(text('p.'));
        expect(await fetch_github_content({ fetch, github_api_token: 'secret' }, FILE)).toBe(Base64.encode('p.'));
        expect(requests).toEqual([{ url: API_FILE, authorization: 'Bearer secret' }]);
    });

    it.each(['https://example.com/x.js', 'https://api.github.com.example.com/x.js', 'https://cdn.jsdelivr.net/gh/u/r/x.js',
        'http://api.github.com/x.js', 'data:text/plain;base64,cC4='])('does not send the token to %s', async (url) => {
        const { fetch, requests } = server(text('p.'));
        await fetch_github_content({ fetch, github_api_token: 'secret' }, url, null, true);
        expect(requests).toEqual([{ url, authorization: null }]);
    });

    it('asks before using the token, only if GitHub refuses without it', async () => {
        const asked: string[] = [];
        const env = (fetch, token: string | null) => ({ fetch, ask_github_token: async (url: string) => { asked.push(url); return token; } });
        const open = server(text('p.'));
        await fetch_github_content(env(open.fetch, 'secret'), FILE);
        expect(asked).toEqual([]);
        expect(open.requests).toEqual([{ url: API_FILE, authorization: null }]);

        const allowed = server(json({ message: 'Not Found' }, 404), text('p.'));
        expect(await fetch_github_content(env(allowed.fetch, 'secret'), FILE)).toBe(Base64.encode('p.'));
        expect(asked).toEqual([API_FILE]);
        expect(allowed.requests.map(request => request.authorization)).toEqual([null, 'Bearer secret']);

        const refused = server(json({ message: 'Not Found' }, 404));
        await expect(fetch_github_content(env(refused.fetch, null), FILE)).rejects.toThrow('Not Found');
        expect(refused.requests.every(request => request.authorization === null)).toBe(true);

        const other = server(json({ message: 'Not Found' }, 404));
        asked.length = 0;
        await expect(fetch_github_content(env(other.fetch, 'secret'), 'https://example.com/x', null, true)).rejects.toThrow();
        expect(asked).toEqual([]);      // not for another site
        expect(other.requests.every(request => request.authorization === null)).toBe(true);
    });

    it('decodes the JSON answers of the API, and tries twice', async () => {
        const { fetch, requests } = server(json({ message: 'try again' }, 500), json({ content: 'c\nC4=\n' }));
        expect((await fetch_github_content({ fetch }, FILE, 'p')).str).toBe('p("cC4=")');
        expect(requests).toHaveLength(2);
    });

    it('reads the version in the address, if there is one', () => {
        const api = 'https://api.github.com/repos/user/repo/contents';
        expect(public_url_github('https://github.com/user/repo/blob/v1.0+x/a.lp')).toBe(`${api}/a.lp?ref=v1.0%2Bx`);
        expect(public_url_github('https://github.com/user/repo/tree/dev/dir')).toBe(`${api}/dir?ref=dev`);
        expect(public_url_github('https://github.com/user/repo/blob/HEAD/a.lp')).toBe(`${api}/a.lp`);
        expect(public_url_github('https://github.com/user/repo')).toBe(`${api}/`);
        // jsDelivr without a version
        expect(public_url_github(public_url_github_from_jsDelivr('https://cdn.jsdelivr.net/gh/user/repo/a.lp'))).toBe(`${api}/a.lp`);
    });

    it('reports the messages of the API', async () => {
        const { fetch } = server(json({ message: 'Not Found' }, 404));
        await expect(fetch_github_content({ fetch }, FILE)).rejects.toThrow('Not Found');
    });
});

describe('GitHub', () => {
    const context_with = (fetch) => test_context({
        fetch_github_content: (url, predicate) => fetch_github_content({ fetch }, url, predicate),
    });
    const run = (input, values, context) => github.apply(input, options_of(github.default_extra_options, values), context);

    it('adds the content of the file to every model', async () => {
        const output = await run(models(['a'], ['b']), { url: FILE }, context_with(server(text('p.')).fetch));
        expect(strings(output)).toEqual([['a', '__base64__("cC4=")'], ['b', '__base64__("cC4=")']]);
    });

    it('replaces the URLs in the input with the content of the files (also from jsDelivr)', async () => {
        const { fetch, requests } = server(text('p.'));
        const url = Base64.encode('https://cdn.jsdelivr.net/gh/user/repo@main/dir/a.lp');
        const output = await run(models(['a', `__base64__("${url}")`]), { url: '*' }, context_with(fetch));
        expect(strings(output)).toEqual([['a', '__base64__("cC4=")']]);
        expect(requests.map(request => request.url)).toEqual([API_FILE]);
    });

    it('refuses other sites, and forwards the input', async () => {
        const context = context_with(server(text('p.')).fetch);
        const input = models(['a']);
        expect(await run(input, { url: 'https://github.com.example.com/x' }, context)).toBe(input);
        expect(context.errors).toHaveLength(1);
    });
});

describe('List GitHub', () => {
    const files = ['a.lp', 'b.md'].map(file => ({ html_url: `https://github.com/user/repo/blob/main/${file}` }));
    const run = (values, context) => list_github.apply(models(['a']), options_of(list_github.default_extra_options, values), context);

    it('lists the files matching the filter', async () => {
        const { fetch, requests } = server(json(files));
        const output = await run({ url: 'https://github.com/user/repo', filter: '\\.lp$' }, test_context({ fetch }));
        expect(strings(output)).toEqual([['a', `__base64__("${Base64.encode(files[0].html_url)}")`]]);
        expect(requests[0].url).toBe('https://api.github.com/repos/user/repo/contents/');
    });

    it('lists the files of jsDelivr if the API fails, without sending the token there', async () => {
        const { fetch, requests } = server(json({ message: 'rate limit' }, 403),
            text('<html>\n<a rel="nofollow" href="/gh/user/repo@1/a.lp">a.lp</a>\n</html>'));
        const context = test_context({ fetch, fetch_github_api: (url) => fetch_github_api({ fetch, github_api_token: 'secret' }, url) });
        const output = await run({ url: 'https://github.com/user/repo' }, context);
        expect(strings(output)).toEqual([['a', `__base64__("${Base64.encode('https://cdn.jsdelivr.net/gh/user/repo@1/a.lp')}")`]]);
        expect(requests.map(request => request.authorization)).toEqual(['Bearer secret', null]);
    });
});
