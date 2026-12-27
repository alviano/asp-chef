import { expect, test } from '@playwright/test';
import { Base64 } from 'js-base64';
import { compress } from 'dumbo-svelte/compress';

const FOLDER = 'https://github.com/user/repo/tree/main/folder';

function link(policy: string | null) {
    const ingredient = (operation: string, options: object) => ({
        id: operation, operation, options: { stop: false, apply: true, show: true, readonly: false, ...options },
    });
    return '/#' + compress({
        version: 1, input: ['a.'], recipe: [
            ...(policy ? [ingredient('Set HTTP Cache Policy', { value: policy })] : []),
            ingredient('List GitHub', { predicate: 'file', url: FOLDER, filter: '' }),
            ingredient('GitHub', { predicate: 'file', url: '*' }),
        ],
    }) + '%21';
}

for (const policy of [null, 'reload']) {
    test(`Files on GitHub are ${policy ? 'downloaded again, if the recipe asks for it' : 'not downloaded again when the input changes'}`, async ({ page }) => {
        const requests: string[] = [];
        let content = 'first';
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        await page.route('https://api.github.com/**', async route => {
            const { pathname } = new URL(route.request().url());
            requests.push(pathname.split('/').pop());
            await route.fulfill({
                headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
                ...(pathname.endsWith('.txt')
                    ? { contentType: 'text/plain', body: content }
                    : { contentType: 'application/json', body: JSON.stringify([{ html_url: 'https://github.com/user/repo/blob/main/folder/x.txt' }]) }),
            });
        });
        const output = page.getByTestId('OutputPanel-textarea').locator('.d-test');
        const expected = (text: string) => `file("${Base64.encode(text)}").`;

        await page.goto(link(policy));
        await expect(output).toContainText(expected('first'), { timeout: 15000 });
        expect(new Set(requests)).toEqual(new Set(['folder', 'x.txt']));

        const before = requests.length;
        content = 'second';
        await page.getByTestId('InputPanel-textarea').getByRole('textbox').fill('b.');
        await expect(output).toContainText('b.', { timeout: 10000 });
        await expect(output).toContainText(expected(policy ? 'second' : 'first'));
        if (policy) {
            expect(requests.length).toBeGreaterThan(before);
            return;
        }
        expect(requests).toEqual(['folder', 'x.txt']);

        // the button to reload the recipe downloads the files again
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        await page.getByRole('menuitem', { name: 'Reload recipe' }).click();
        await expect(output).toContainText(expected('second'), { timeout: 10000 });
        expect(requests).toEqual(['folder', 'x.txt', 'folder', 'x.txt']);
    });
}
