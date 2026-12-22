import {expect, test} from '@playwright/test';
import {TestRecipe} from "./utils.js";

// Settings are in $lib/state.svelte.ts, saved in the local storage by an effect.
test.describe("Settings", () => {
    let recipe;

    test.beforeEach(async ({ page }) => {
        recipe = await TestRecipe.create(page);
    });

    const stored = (page, key) => page.evaluate(key => localStorage.getItem(key), key);

    test("the privacy policy acceptance and the generated clingo remote uuid are saved and kept", async ({ page }) => {
        expect(await stored(page, 'privacy-policy')).toBe('accepted');
        const uuid = await stored(page, 'clingo-remote-uuid');
        expect(uuid).toMatch(/^[0-9a-f-]{36}$/);
        await page.reload();
        await expect(page.getByRole('button').filter({ hasText: 'Accept and close' })).toHaveCount(0);
        expect(await stored(page, 'clingo-remote-uuid')).toBe(uuid);
    });

    test("a setting changed in the options modal is saved and restored", async ({ page }) => {
        await page.locator('button:has(.bi-gear)').click();
        const server_url = page.locator('input[name="server"]');
        await server_url.fill('http://localhost:1234');
        await expect.poll(() => stored(page, 'server-url')).toBe('http://localhost:1234');
        await page.reload();
        await page.locator('button:has(.bi-gear)').click();
        await expect(page.locator('input[name="server"]')).toHaveValue('http://localhost:1234');
    });

    test("a toggle is saved (remote clingo)", async ({ page }) => {
        expect(await stored(page, 'clingo-remote-on')).toBe('false');
        await page.locator('button:has(.bi-cloud-check)').click();
        await expect.poll(() => stored(page, 'clingo-remote-on')).toBe('true');
    });

    test("the baking delay is a slider, and its value is saved", async ({ page }) => {
        await page.locator('button:has(.bi-gear)').click();
        const delay = page.locator('input[name="delay"]');
        await expect(delay).toHaveAttribute('type', 'range');
        await delay.evaluate((element: HTMLInputElement) => {
            element.value = '300';
            element.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await expect.poll(() => stored(page, 'baking-delay')).toBe('300');
    });

});
