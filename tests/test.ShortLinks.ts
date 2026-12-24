import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * Short links: /s/PATH opens the recipe whose URL is in the file PATH.url of a repository on GitHub.
 */

for (const path of ['/s', '/s/index']) {
    test(`Short link ${path} opens the examples`, async ({ page }) => {
        const link = compress({ version: 1, input: ['from_a_short_link.'], recipe: [] }) + '%21';
        const requests: string[] = [];
        await page.route(/\.url(\?|$)/, async route => {
            requests.push(route.request().url());
            await route.fulfill({
                body: `https://asp-chef.alviano.net/#${link}`,
                contentType: 'text/plain',
                headers: { 'access-control-allow-origin': '*' },
            });
        });
        await page.goto(path);
        await expect(page.getByTestId('InputPanel-textarea')).toContainText('from_a_short_link.', { timeout: 15000 });
        expect(requests).toHaveLength(1);
        expect(requests[0]).toMatch(/\/index\.url/);
    });
}

test("Short links are opened also when the API of GitHub refuses (too many requests)", async ({ page }) => {
    const link = compress({ version: 1, input: ['from_another_address.'], recipe: [] }) + '%21';
    const hosts: string[] = [];
    await page.route(/\.url(\?|$)/, async route => {
        const { hostname } = new URL(route.request().url());
        hosts.push(hostname);
        await route.fulfill({
            status: hostname === 'api.github.com' ? 403 : 200,
            body: hostname === 'api.github.com' ? '{"message": "API rate limit exceeded"}' : `https://asp-chef.alviano.net/#${link}`,
            headers: { 'access-control-allow-origin': '*' },
        });
    });
    await page.goto('/s/index');
    await expect(page.getByTestId('InputPanel-textarea')).toContainText('from_another_address.', { timeout: 15000 });
    expect(hosts).toEqual(['api.github.com', 'raw.githubusercontent.com']);
});

test("A short link updated with a newer version opens the one kept for this version", async ({ page }) => {
    const files: string[] = [];
    await page.route(/\.url(\?|$)/, async route => {
        const file = new URL(route.request().url()).pathname.split('/contents/')[1];
        files.push(file);
        const kept = file === 'v2/x.url';
        await route.fulfill({
            body: `https://asp-chef.alviano.net/#${compress({ version: kept ? 2 : 3, input: [kept ? 'kept.' : 'newer.'], recipe: [] })}%21`,
            contentType: 'text/plain',
            headers: { 'access-control-allow-origin': '*' },
        });
    });
    await page.goto('/s/x');
    await expect(page.getByTestId('InputPanel-textarea')).toContainText('kept.', { timeout: 15000 });
    expect(files).toEqual(['x.url', 'v2/x.url']);
});
