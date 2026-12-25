import {expect, type Page, test} from '@playwright/test';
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

/** A repository on GitHub with these files, that the app can write; it collects what is written. */
async function repository(page: Page, files: Record<string, string>, path: string) {
    const written: Record<string, string> = {};
    await page.route('https://api.github.com/**', async route => {
        const request = route.request();
        const file = new URL(request.url()).pathname.split('/contents/')[1];
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        if (request.method() === 'PUT') {
            written[file] = Buffer.from(request.postDataJSON().content, 'base64').toString();
            await route.fulfill({ status: 201, json: {}, headers });
        } else if (request.method() === 'GET' && file in files) {
            await route.fulfill({ json: { sha: '1', content: Buffer.from(files[file]).toString('base64') }, headers });
        } else {
            await route.fulfill({ status: request.method() === 'GET' ? 404 : 204, body: '', headers });
        }
    });
    await page.addInitScript((path) => {
        localStorage.setItem('github-api-token', 'secret');
        localStorage.setItem('github-slug', path);
    }, path);
    return written;
}

const link = (version: number, input: string) => `https://asp-chef.alviano.net/#${compress({ version, input: [input], recipe: [] })}%21`;

async function copy_short_link(page: Page) {
    await page.goto(new URL(link(2, 'mine.')).hash.replace(/^/, '/'));
    await page.getByRole('button', { name: 'Share the recipe' }).click();
    await page.getByTestId('Share-short').click();
    await page.locator('dialog[open]').getByRole('button', { name: /confirm|ok|yes/i }).click();
}

test("Saving a short link over one of version 1 keeps the old one", async ({ page }) => {
    const old = link(1, 'old.');
    const written = await repository(page, { 'lesson.url': old }, 'lesson');
    await copy_short_link(page);
    await expect(page.getByText('it is kept in v1/lesson.url')).toBeVisible();
    expect(Object.keys(written)).toEqual(['v1/lesson.url', 'lesson.url']);
    expect(written['v1/lesson.url']).toBe(old);
    expect(written['lesson.url']).not.toBe(old);
});

test("The folders of the versions are reserved: no short link is saved there", async ({ page }) => {
    const written = await repository(page, {}, 'v1/lesson');
    await copy_short_link(page);
    await expect(page.getByText('The folder v1 is reserved')).toBeVisible();
    expect(written).toEqual({});
});

test("Open a link safely: a short link that cannot be loaded is reported", async ({ page }) => {
    await repository(page, {}, '');
    await page.goto('/');
    await expect(page.getByTestId('InputPanel-textarea')).toBeVisible({ timeout: 15000 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('s');
    const dialog = page.locator('dialog[open]');
    await dialog.getByPlaceholder('URL recipe').fill('https://asp-chef.alviano.net/s/missing');
    await dialog.getByRole('button', { name: /^Load/ }).click();
    await expect(page.getByText('Cannot load the short link (GitHub returned 404)')).toBeVisible();
});
