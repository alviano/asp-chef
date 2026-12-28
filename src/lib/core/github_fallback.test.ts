import { describe, expect, it } from 'vitest';
import { Base64 } from 'js-base64';
import { fetch_github, fetch_github_content } from './helpers';
import { expand_short_link } from './recipe_format';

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
