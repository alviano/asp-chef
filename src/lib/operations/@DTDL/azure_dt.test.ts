import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AzureDT, azure_dt_origin } from './azure_dt';

const ENDPOINT = 'https://myadt.api.weu.digitaltwins.azure.net';
let requests: { url: string, authorization: string | null, body: any }[];
let answers: unknown[];     // of Azure Digital Twins, in order

beforeEach(() => {
    requests = [];
    answers = [];
    AzureDT.remove_credentials();
    AzureDT.save_credentials_in_session_storage('tenant', 'client', 'secret');
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        requests.push({ url, authorization: new Headers(init.headers).get('authorization'), body: init.body });
        return url.startsWith('https://login.microsoftonline.com/')
            ? Response.json({ access_token: `token-${requests.length}`, expires_in: 3600 })
            : Response.json(answers.shift() ?? {});
    });
    return () => vi.unstubAllGlobals();
});

describe('the endpoint of Azure Digital Twins', () => {
    it.each([ENDPOINT, `${ENDPOINT}/`, `${ENDPOINT}/some/path`, 'myadt.api.weu.digitaltwins.azure.net', ` ${ENDPOINT} `,
        'HTTPS://MyADT.api.weu.DigitalTwins.azure.net'])('accepts %s', (endpoint) => {
        expect(azure_dt_origin(endpoint)).toBe(ENDPOINT);
    });

    const REFUSED = [
        'https://evil.example', 'http://myadt.digitaltwins.azure.net', 'https://digitaltwins.azure.net.evil.example',
        'https://evildigitaltwins.azure.net', 'https://digitaltwins.azure.net', 'https://myadt.digitaltwins.azure.net@evil.example',
        'https://evil.example/.digitaltwins.azure.net', 'https://evil.example#.digitaltwins.azure.net',
        'https://evil.example\\.digitaltwins.azure.net', 'https://myadt.digitaltwins.azure.net:8443', '//evil.example',
        'data:text/plain,x', 'https://', '',
    ];
    it.each(REFUSED)('refuses "%s", without any request', async (endpoint) => {
        await expect(AzureDT.query_twins(endpoint, 'v', 'q')).rejects.toThrow(/endpoint/);
        await expect(AzureDT.get_relationships(endpoint, 'v', 't')).rejects.toThrow(/endpoint/);
        await expect(AzureDT.patch_twin(endpoint, 'v', 't', [])).rejects.toThrow(/endpoint/);
        expect(requests).toEqual([]);
    });
});

describe('AzureDT', () => {
    it('reads all the pages, with one token', async () => {
        answers = [{ value: [{ $dtId: 'a' }], continuationToken: 'next' }, { value: [{ $dtId: 'b' }] }];
        expect(await AzureDT.query_twins(ENDPOINT, '2023-10-31', 'SELECT')).toEqual([{ $dtId: 'a' }, { $dtId: 'b' }]);
        expect(requests.map(request => request.url)).toEqual([
            'https://login.microsoftonline.com/tenant/oauth2/v2.0/token',
            ...Array(2).fill(`${ENDPOINT}/query?api-version=2023-10-31`),
        ]);
        expect(requests.slice(1).map(request => request.authorization)).toEqual(['Bearer token-1', 'Bearer token-1']);
        expect(JSON.parse(requests[2].body)).toEqual({ query: 'SELECT', continuationToken: 'next' });
    });

    it.each([`${ENDPOINT}/digitaltwins/t/relationships?page=2`, '/digitaltwins/t/relationships?page=2'])('reads all the pages of relationships (%s)', async (nextLink) => {
        answers = [{ value: [{ $relationshipId: 'a' }], nextLink }, { value: [{ $relationshipId: 'b' }] }];
        expect(await AzureDT.get_relationships(ENDPOINT, 'v', 't')).toEqual([{ $relationshipId: 'a' }, { $relationshipId: 'b' }]);
        expect(requests.slice(1).map(request => request.url)).toEqual([
            `${ENDPOINT}/digitaltwins/t/relationships?api-version=v`, `${ENDPOINT}/digitaltwins/t/relationships?page=2`]);
    });

    it('does not send the token to a next page on another site', async () => {
        answers = [{ value: [], nextLink: 'https://evil.example/' }];
        await expect(AzureDT.get_relationships(ENDPOINT, 'v', 't')).rejects.toThrow('another site');
        expect(requests).toHaveLength(2);   // the token, and the first page
    });

    it('asks for another token when the credentials change', async () => {
        await AzureDT.query_twins(ENDPOINT, 'v', 'q');
        AzureDT.save_credentials_in_session_storage('other', 'client', 'secret');
        await AzureDT.query_twins(ENDPOINT, 'v', 'q');
        expect(requests[2].url).toBe('https://login.microsoftonline.com/other/oauth2/v2.0/token');
        expect(requests[3].authorization).toBe('Bearer token-3');
    });

    it('encodes the ID of the twin', async () => {
        await AzureDT.patch_twin(ENDPOINT, 'v', 'a/b?c', [{ op: 'replace', path: '/x', value: 1 }]);
        expect(requests[1].url).toBe(`${ENDPOINT}/digitaltwins/a%2Fb%3Fc?api-version=v`);
        expect(JSON.parse(requests[1].body)).toEqual([{ op: 'replace', path: '/x', value: 1 }]);
    });

    it('requires credentials', async () => {
        AzureDT.remove_credentials();
        await expect(AzureDT.query_twins(ENDPOINT, 'v', 'q')).rejects.toThrow('No Azure credentials');
        expect(requests).toEqual([]);
    });
});
