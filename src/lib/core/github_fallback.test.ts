import { describe, expect, it } from 'vitest';
import { Base64 } from 'js-base64';
import { fetch_github, fetch_github_content } from './helpers';
import { compress, expand_short_link, RECIPE_FORMAT_VERSION, save_short_link } from './recipe_format';

const API = 'https://api.github.com/repos/user/repo/contents/a/file.txt';
const RAW = 'https://raw.githubusercontent.com/user/repo/HEAD/a/file.txt';
const CDN = 'https://cdn.jsdelivr.net/gh/user/repo/a/file.txt';

/** A network with these answers (a status, or the text of the file); any other address is not reachable. */
function network(answers: Record<string, number | string>) {
    const requests: [string, RequestInit | undefined][] = [];
    const fetch = async (url: string, init?: RequestInit) => {
        requests.push([url, init]);
        const answer = answers[url];
        if (answer === undefined) {
            throw new TypeError('Failed to fetch');
        }
        return typeof answer === 'number' ? new Response('{"message": "refused"}', { status: answer }) : new Response(answer);
    };
    return { fetch: fetch as typeof globalThis.fetch, requests, urls: () => requests.map(([url]) => url) };
}

describe('files on GitHub when its API refuses', () => {
    it('the API is enough when it answers', async () => {
        const net = network({ [API]: 'api', [RAW]: 'raw' });
        expect(await (await fetch_github(net, API)).text()).toBe('api');
        expect(net.urls()).toEqual([API]);
    });

    it.each([403, 429])('%i: the file is taken from raw, without the token', async (status) => {
        const [api, raw] = [`${API}?ref=main`, RAW.replace('HEAD', 'main')];
        const net = network({ [api]: status, [raw]: 'raw' });
        const content = await fetch_github_content({ ...net, github_api_token: 'secret' }, 'https://github.com/user/repo/blob/main/a/file.txt');
        expect(Base64.decode(content)).toBe('raw');
        expect(net.urls()).toEqual([api, raw]);
        expect(JSON.stringify(net.requests[0])).toContain('secret');
        expect(JSON.stringify(net.requests[1])).not.toContain('secret');
    });

    it('then from jsDelivr', async () => {
        const net = network({ [API]: 403, [CDN]: 'cdn' });
        expect(await (await fetch_github(net, API)).text()).toBe('cdn');
        expect(net.urls()).toEqual([API, RAW, CDN]);
    });

    it('of the same version', async () => {
        const net = network({ [`${API}?ref=v1`]: 403, [CDN.replace('/repo/', '/repo@v1/')]: 'cdn' });
        expect(await (await fetch_github(net, `${API}?ref=v1`)).text()).toBe('cdn');
        expect(net.urls()[1]).toBe(RAW.replace('HEAD', 'v1'));
    });

    it('the answer of the API is given when nobody has the file', async () => {
        const response = await fetch_github(network({ [API]: 403, [RAW]: 404, [CDN]: 404 }), API);
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ message: 'refused' });
    });

    it('the user is asked for the token only if no public address has the file', async () => {
        const asked: [string, boolean][] = [];
        const ask_github_token = async (url: string, limit_reached: boolean) => { asked.push([url, limit_reached]); return null; };
        const limited = (net: ReturnType<typeof network>) => ({
            ask_github_token,
            fetch: (async (url: string, init?: RequestInit) => url === API
                ? new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }) : net.fetch(url, init)) as typeof fetch,
        });
        expect(await (await fetch_github(limited(network({ [RAW]: 'raw' })), API)).text()).toBe('raw');
        expect(await (await fetch_github(limited(network({ [CDN]: 'cdn' })), API)).text()).toBe('cdn');
        expect(asked).toEqual([]);

        expect((await fetch_github(limited(network({ [RAW]: 404, [CDN]: 404 })), API)).status).toBe(403);
        await fetch_github({ ...network({ [API]: 403, [RAW]: 404, [CDN]: 404 }), ask_github_token }, API);     // not for the limit
        await fetch_github({ ...network({ [API]: 404 }), ask_github_token }, API);
        expect(asked).toEqual([[API, true], [API, false], [API, false]]);
    });

    it('a missing file, a list of files and other sites are not searched elsewhere', async () => {
        for (const [url, status] of [[API, 404], ['https://api.github.com/repos/user/repo/contents/', 403], ['https://example.org/repos/user/repo/contents/x', 403]] as const) {
            const net = network({ [url]: status });
            expect((await fetch_github(net, url)).status).toBe(status);
            expect(net.urls()).toEqual([url]);
        }
    });

    it('short links', async () => {
        const path = 'tutorials/a%20b@c.url';
        const net = network({
            [`https://api.github.com/repos/user/repo/contents/tutorials/a b@c.url`]: 403,
            [`https://raw.githubusercontent.com/user/repo/HEAD/${path}`]: 'https://asp-chef.alviano.net/#recipe!',
        });
        expect(await expand_short_link('https://asp-chef.alviano.net/s/tutorials/a%20b@c#user/repo', net, '')).toBe('/#recipe!');
        expect(await expand_short_link('https://asp-chef.alviano.net/v2/s/tutorials/a%20b@c#user/repo', net, '')).toBe('/#recipe!');
        await expect(expand_short_link('https://asp-chef.alviano.net/s/x#user/repo',
            network({ 'https://api.github.com/repos/user/repo/contents/x.url': 403 }))).rejects.toThrow('try again in one hour');
    });
});

describe('short links updated with a newer version of the app', () => {
    const FILE = 'https://api.github.com/repos/user/repo/contents/a/x.url';
    const KEPT = `https://api.github.com/repos/user/repo/contents/v${RECIPE_FORMAT_VERSION}/a/x.url`;
    const link = (version: number, text: string) => `https://asp-chef.alviano.net/#${compress({ version, input: text, recipe: [] })}%21`;
    const current = link(RECIPE_FORMAT_VERSION, 'current.'), newer = link(RECIPE_FORMAT_VERSION + 1, 'newer.');
    const kept = link(RECIPE_FORMAT_VERSION, 'kept.');
    const expand = (net: ReturnType<typeof network>, hash = '#user/repo', prefix = '') => expand_short_link(`https://asp-chef.alviano.net${prefix}/s/a/x${hash}`, net, 'https://asp-chef.alviano.net');

    it('the file kept for this version is used', async () => {
        const net = network({ [FILE]: newer, [KEPT]: kept });
        expect(await expand(net)).toBe(kept);
        expect(net.urls()).toEqual([FILE, KEPT]);
        expect(await expand(net, '#user/repo', `/v${RECIPE_FORMAT_VERSION}`)).toBe(kept);
        expect(await expand(net, '#abc;user/repo')).toBe(kept.replace('/#', '/open#abc;'));
    });

    it('it is not asked if the link opens in this version', async () => {
        for (const url of [current, link(0, 'old.'), 'https://asp-chef.alviano.net/#broken!']) {
            const net = network({ [FILE]: url, [KEPT]: kept });
            expect(await expand(net)).toBe(url);
            expect(net.urls()).toEqual([FILE]);
        }
    });

    it('an address with a version (/v1/s/...) gives the recipe of that version', async () => {
        const of_version_1 = 'https://api.github.com/repos/user/repo/contents/v1/a/x.url';
        const old = link(1, 'old.');
        expect(await expand(network({ [FILE]: link(2, 'new.'), [of_version_1]: old }), '#user/repo', '/v1')).toBe(old);
        expect(await expand(network({ [FILE]: old }), '#user/repo', '/v1')).toBe(old);
    });

    it('the token is not asked for that file, and used if it was needed for the link', async () => {
        const asked: string[] = [];
        const ask_github_token = async (url: string) => { asked.push(url); return 'secret'; };
        const net = network({ [FILE]: newer, [KEPT]: 404 });
        const url = 'https://asp-chef.alviano.net/s/a/x#user/repo';
        expect(await expand_short_link(url, { ...net, ask_github_token }, 'https://asp-chef.alviano.net')).toBe(newer);
        expect(asked).toEqual([]);

        const authorized = async (address: string, init?: RequestInit) => {
            const answer = { [FILE]: newer, [KEPT]: kept }[address];
            return new Headers(init?.headers).get('authorization') === 'Bearer secret' ? new Response(answer) : new Response('{}', { status: 404 });
        };
        expect(await expand_short_link(url, { fetch: authorized as typeof fetch, ask_github_token }, 'https://asp-chef.alviano.net')).toBe(kept);
        expect(asked).toEqual([FILE]);
    });

    it('without that file, or if it is not reachable, the link is the newer one', async () => {
        expect(await expand(network({ [FILE]: newer, [KEPT]: 404 }))).toBe(newer);
        expect(await expand(network({ [FILE]: newer }))).toBe(newer);
    });
});

describe('saving a short link', () => {
    const link = (version: number | undefined, input: string) => `https://asp-chef.alviano.net/#${compress({ version, input, recipe: [] })}%21`;
    const updated = link(2, 'updated.');

    /** A repository with these files: it refuses to write a file without its current sha, as GitHub does. */
    function repository(files: Record<string, string>, read_only: string[] = []) {
        const writes: string[] = [];
        const fetch = async (url: string, init?: RequestInit) => {
            const file = url.replace('https://api.github.com/repos/user/repo/contents/', '');
            const sha = file in files ? `sha of ${files[file]}` : undefined;
            if (init?.method !== 'PUT') {
                return sha ? Response.json({ sha, content: Base64.encode(files[file]).replace(/(.{60})/g, '$1\n') }) : new Response('{}', { status: 404 });
            }
            const body = JSON.parse(String(init.body));
            if (read_only.includes(file) || body.sha !== sha) {
                return new Response('{}', { status: 409 });
            }
            files[file] = Base64.decode(body.content);
            writes.push(file);
            return new Response('{}', { status: sha ? 200 : 201 });
        };
        return { files, writes, env: { fetch: fetch as typeof globalThis.fetch, github_api_token: 'secret' } };
    }

    it('the link of an older version is kept, before it is replaced', async () => {
        for (const version of [undefined, 0, 1]) {
            const old = link(version, 'old.');
            const { files, writes, env } = repository({ 'a/x.url': old });
            expect(await save_short_link(updated, 'a/x', 'user/repo', env)).toEqual({ file: 'a/x.url', kept: 'v1/a/x.url' });
            expect(files).toEqual({ 'a/x.url': updated, 'v1/a/x.url': old });
            expect(writes).toEqual(['v1/a/x.url', 'a/x.url']);
        }
    });

    it('it takes the place of one kept before', async () => {
        const { files, env } = repository({ 'x.url': link(1, 'second.'), 'v1/x.url': link(1, 'first.') });
        await save_short_link(updated, 'x', 'user/repo', env);
        expect(files).toEqual({ 'x.url': updated, 'v1/x.url': link(1, 'second.') });
    });

    it('nothing to keep: a new link, the same version, a file that is not a link', async () => {
        for (const files of [{}, { 'x.url': link(2, 'old.') }, { 'x.url': 'not a link' }] as Record<string, string>[]) {
            const { writes, env } = repository(files);
            expect(await save_short_link(updated, 'x', 'user/repo', env)).toEqual({ file: 'x.url' });
            expect(files).toEqual({ 'x.url': updated });
            expect(writes).toEqual(['x.url']);
        }
    });

    it('a link of an older version does not replace a newer one: it is saved for its version', async () => {
        for (const version of [0, 1]) {
            const old = link(version, 'old.');
            const { files, writes, env } = repository({ 'x.url': updated, 'v1/x.url': link(1, 'before.') });
            expect(await save_short_link(old, 'x', 'user/repo', env)).toEqual({ file: 'v1/x.url', version: 1 });
            expect(files).toEqual({ 'x.url': updated, 'v1/x.url': old });
            expect(writes).toEqual(['v1/x.url']);
        }
    });

    it('version 0 and 1 have the same app: nothing to keep', async () => {
        const { files, env } = repository({ 'x.url': link(0, 'old.') });
        await save_short_link(link(1, 'new.'), 'x', 'user/repo', env);
        expect(files).toEqual({ 'x.url': link(1, 'new.') });
    });

    it('the folders of the versions are reserved', async () => {
        const { writes, env } = repository({});
        for (const path of ['v1/x', 'v2/a/x', '/v10/x']) {
            await expect(save_short_link(updated, path, 'user/repo', env)).rejects.toThrow('reserved');
        }
        expect(writes).toEqual([]);
        for (const path of ['v1', 'v1x/x', 'video/x', 'a/v1/x']) {
            expect((await save_short_link(updated, path, 'user/repo', env)).file).toBe(`${path}.url`);
        }
    });

    it('if the old link cannot be kept, it is not replaced', async () => {
        const old = link(1, 'old.');
        const { files, env } = repository({ 'x.url': old }, ['v1/x.url']);
        await expect(save_short_link(updated, 'x', 'user/repo', env)).rejects.toThrow('Failed to write on GitHub');
        expect(files).toEqual({ 'x.url': old });
    });
});
