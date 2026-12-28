import {test} from '@playwright/test';
import {TestRecipe} from "./utils.js";
import {expect} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

test.describe("Markdown", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    test("heading", async () => {
        await recipe.input(`
foo(a,b).
foo(c,d).
__base64__("IyBGaXJzdCBsZXZlbCB0aXRsZQoKe3s9IChZLFgpIDogZm9vKFksWCkgfX0gCgp8IEZvbyB8IEJhciB8CnwgLS0tIHwgLS0tIHwKe3sKICAjc2hvdyB0cigiRm9vIiwgIkJhciIpLgogICNzaG93IHRyKFgsWSkgOiBmb28oWCxZKS4KfX0KCk15IGxpc3Q6Cnt7IAogICNzaG93IHVsKFgsWSkgOiBmb28oWCxZKS4KICAjc2hvdyB0ZXJtX3NlcGFyYXRvcigiIHRvICIpLgp9fQoKCk15IGxpc3Q6Cnt7IAogICNzaG93IChYLFkpIDogZm9vKFgsWSkuCiAgI3Nob3cgdGVybV9zZXBhcmF0b3IoIiB0byAiKS4KICAjc2hvdyBwcmVmaXgoIi0gIikuCn19Cg==").
        `.trim());
        await recipe.markdown(async output => {
            await expect(output.getByRole("heading", { name: "First level title" })).toBeVisible();
        });
    });

    test("query", async () => {
        await recipe.input(`
foo(a,b).
foo(c,d).
__base64__("IyBGaXJzdCBsZXZlbCB0aXRsZQoKe3s9IChZLFgpIDogZm9vKFksWCkgfX0gCgp8IEZvbyB8IEJhciB8CnwgLS0tIHwgLS0tIHwKe3sKICAjc2hvdyB0cigiRm9vIiwgIkJhciIpLgogICNzaG93IHRyKFgsWSkgOiBmb28oWCxZKS4KfX0KCk15IGxpc3Q6Cnt7IAogICNzaG93IHVsKFgsWSkgOiBmb28oWCxZKS4KICAjc2hvdyB0ZXJtX3NlcGFyYXRvcigiIHRvICIpLgp9fQoKCk15IGxpc3Q6Cnt7IAogICNzaG93IChYLFkpIDogZm9vKFgsWSkuCiAgI3Nob3cgdGVybV9zZXBhcmF0b3IoIiB0byAiKS4KICAjc2hvdyBwcmVmaXgoIi0gIikuCn19Cg==").
        `.trim());
        await recipe.markdown(async output => {
            await expect(output.getByText('a, b c, d')).toBeVisible();
        });
    });

    test("hostile Markdown is sanitized: no raw HTML, no javascript: link, no script runs", async () => {
        // a Markdown ingredient renders the content with {@html}; its content comes from the input, i.e. from anyone
        // who shares a recipe. Raw HTML must be escaped, javascript: links dropped, and nothing must execute.
        let dialog = false;
        recipe.page.on('dialog', d => { dialog = true; d.dismiss().catch(() => { /* ignore */ }); });
        const md = [
            '<img src=x onerror="window.__xss = true">',
            '<script>window.__xss = true</script>',
            '<svg onload="window.__xss = true"></svg>',
            '[c](javascript:void(window.__xss = true))',
        ].join('\n\n');
        const b64 = Buffer.from(md).toString('base64');
        await recipe.input(`__base64__("${b64}").`);
        await recipe.markdown(async output => {
            await expect(output).toContainText('onerror=');                 // raw HTML shown as text, not parsed
            await expect(output.locator('img, script, svg')).toHaveCount(0); // no live element from it
            await expect(output.locator('a[href^="javascript:"]')).toHaveCount(0);
        });
        expect(await recipe.page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss ?? false)).toBe(false);
        expect(dialog).toBe(false);
    });

    test("qrcode link is rendered as a QR code image", async () => {
        await recipe.input(`__base64__("IyBRUgoKW2h0dHBzOi8vZXhhbXBsZS5vcmcvcmVjaXBlXShxcmNvZGUpCg==").`);
        await recipe.markdown(async output => {
            const image = output.locator('img.qrcode');
            await expect(image).toHaveAttribute('alt', 'https://example.org/recipe');
            await expect(image).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
            await expect(image).toHaveJSProperty('naturalWidth', 200);
        });
    });
});

test("Markdown shows more than 1000 models, each with its query", async ({ page }) => {
    const options = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
    const recipe = [
        { id: 'S', operation: 'Search Models', options: { ...options, rules: '{p(1..1100)} = 1.', number: 0, raises: false, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false, height: 100 } },
        { id: 'E', operation: 'Encode', options: { ...options, predicate: '__base64__', content: 'Number {{= X : p(X) }}', height: 100 } },
        { id: 'M', operation: 'Markdown', options: { ...options, predicate: '__base64__', echo: false } },
    ];
    await page.addInitScript(() => localStorage.setItem('privacy-policy', 'accepted'));
    await page.goto(`/#${compress({ version: 2, input: [''], recipe })}%21`);
    await expect(page.getByText(/^Number \d+$/)).toHaveCount(1100, { timeout: 25000 });
});
