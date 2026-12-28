import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

const common = { apply: true, show: true, stop: false, readonly: false, hide_header: false };
const capture = { crop_left: 0, crop_right: 0, crop_top: 0, crop_bottom: 0, output_predicate: '__png__', auto_output: 0 };
const markdown = (content: string, predicate: string) => [
    { operation: 'Encode', options: { predicate, content, height: 200 } },
    { operation: 'Markdown', options: { predicate, multistage: false, echo: false, show_model_index: false } },
];

function link_of(ingredients: { operation: string, options: object }[]) {
    const recipe = ingredients.map(({ operation, options }, index) => ({ id: `id-${index}`, operation, options: { ...common, ...options } }));
    return `/#${compress({ version: 2, input: ['a.'], show_ingredient_details: true, show_ingredient_headers: true, recipe })}%21`;
}

test.describe("@preview/Image Capture", () => {
    test("takes a picture of the output above, that Markdown shows", async ({ page }) => {
        await page.goto(link_of([
            ...markdown('# A title\n\nSome text', '__text__'),
            { operation: '@preview/Image Capture', options: capture },
            ...markdown('{{= png(X) : __png__(X) }}', '__picture__'),
        ]));
        await expect(page.getByRole('heading', { name: 'A title' })).toBeVisible({ timeout: 15000 });
        await page.getByRole('button', { name: 'Store Image' }).click();
        const picture = page.getByTestId('Operation').last().locator('img');
        await expect(picture).toBeVisible({ timeout: 15000 });
        // the picture has something in it: not all of its pixels are equal
        await expect.poll(() => picture.evaluate((img: HTMLImageElement) => {
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
            const context = canvas.getContext('2d');
            context.drawImage(img, 0, 0);
            return new Set(new Uint32Array(context.getImageData(0, 0, canvas.width, canvas.height).data.buffer)).size;
        })).toBeGreaterThan(5);
    });

    test("says that there is nothing to capture", async ({ page }) => {
        await page.goto(link_of([{ operation: '@preview/Image Capture', options: capture }]));
        await page.getByRole('button', { name: 'Store Image' }).click({ timeout: 15000 });
        await expect(page.getByText('There is nothing to capture above this ingredient.')).toBeVisible();
    });
});
