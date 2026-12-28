import {describe, expect, it} from 'vitest';
import {apply, CDN_JSDELIVER_DOMAIN} from './npm.logic';
import {models, strings, test_context} from '$lib/core/testing';

describe('npm', () => {
    const url = `${CDN_JSDELIVER_DOMAIN}/npm/some-package@1.0.0/index.lp`;

    it('forwards the input when there is no URL', async () => {
        const input = models(['a']);
        expect(await apply(input, {predicate: '__base64__', url: ''}, test_context())).toBe(input);
    });

    it('adds the fetched content, Base64-encoded, to every model', async () => {
        const fetched: string[] = [];
        const context = test_context({
            fetch: async (the_url) => { fetched.push(the_url); return new Response('p.'); },
        });
        const output = await apply(models(['a'], ['b']), {predicate: '__base64__', url}, context);
        expect(fetched).toEqual([url]);
        expect(strings(output)).toEqual([['a', '__base64__("cC4=")'], ['b', '__base64__("cC4=")']]);
    });

    it('a missing file is an error, and not the content', async () => {
        const context = test_context({fetch: async () => new Response("Couldn't find the requested file", {status: 404})});
        await apply(models(['a']), {predicate: '__base64__', url}, context);
        expect(String(context.errors[0])).toContain('HTTP status 404');
    });

    it('refuses URLs not on jsDelivr and forwards the input', async () => {
        const input = models(['a']);
        const context = test_context();
        expect(await apply(input, {predicate: '__base64__', url: 'https://example.com/x'}, context)).toBe(input);
        expect(context.errors).toHaveLength(1);
    });
});
