import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

/** How many pixels of the canvas are not empty. */
const painted = canvas => canvas.evaluate((canvas: HTMLCanvasElement) => {
    const {data} = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) {
        count += data[i] > 0 ? 1 : 0;
    }
    return count;
});

test.describe("Graph", () => {
    test("draws the links whose nodes are not described", async ({ page }) => {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
        const recipe = [{ id: 'G', operation: 'Graph', options: { stop: false, apply: true, show: true, readonly: false, hide_header: false,
            height: 300, predicate: '__graph__', echo: false, search: '', search_color: 'yellow', search_text_color: 'red' } }];
        await page.goto(`/#${compress({ version: 2, input: ['__graph__(link(a,b),directed). __graph__(node(a),label("A")).'], recipe })}%21`);
        const canvas = page.getByTestId('Operation').locator('canvas');
        await expect(canvas).toBeVisible({ timeout: 15000 });
        await expect.poll(() => painted(canvas)).toBeGreaterThan(300);
        await expect(page.getByTestId('Graph-warning')).toBeHidden();
        expect(errors).toEqual([]);
    });
});
