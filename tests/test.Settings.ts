import {expect, test} from '@playwright/test';
import {choose_in_menu, TestRecipe, with_d_test_elements} from "./utils.js";

// Settings are in $lib/state.svelte.ts, saved in the local storage by an effect.
test.describe("Settings", () => {
    let recipe: TestRecipe;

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
        await choose_in_menu(page, 'Options');
        const server_url = page.locator('input[name="server"]');
        await server_url.fill('http://localhost:1234');
        await expect.poll(() => stored(page, 'server-url')).toBe('http://localhost:1234');
        await page.reload();
        await choose_in_menu(page, 'Options');
        await expect(page.locator('input[name="server"]')).toHaveValue('http://localhost:1234');
    });

    test("a toggle is saved (remote clingo)", async ({ page }) => {
        expect(await stored(page, 'clingo-remote-on')).toBe('false');
        await choose_in_menu(page, 'Options');
        await page.getByLabel('Remote clingo', { exact: true }).click();
        await expect.poll(() => stored(page, 'clingo-remote-on')).toBe('true');
    });

    test("clingo can have more than 4 GB of memory (64-bit addresses), and back", async ({ page }) => {
        const expect_output = (text: string) => with_d_test_elements(page.getByTestId('OutputPanel-textarea'),
            location => expect(location.locator('.d-test')).toHaveText(text, { timeout: 15000 }));
        const workers: string[] = [];
        page.on('worker', worker => workers.push(worker.url()));
        await recipe.input('a.');
        await recipe.search_models('b :- a.');
        await expect_output('a. b.');
        for (const [on, program, output] of [['true', 'e :- a.', 'a. e.'], ['false', 'f :- a.', 'a. f.']]) {
            workers.length = 0;
            await choose_in_menu(page, 'Options');
            await page.getByLabel('More memory for clingo', { exact: true }).click();
            await expect.poll(() => stored(page, 'clingo-64')).toBe(on);
            await page.keyboard.press('Escape');
            await page.getByTestId('SearchModels-rules').getByRole('textbox').fill(program);
            await expect_output(output);
            expect(workers.some(url => /clingo64/.test(url))).toBe(on === 'true');
        }
    });

    test("the columns at the sides can be dragged, and have their usual width with a double click", async ({ page }) => {
        const width = async (name: string) => (await page.locator(`.${name}-column`).boundingBox()).width / page.viewportSize().width * 100;
        for (const [side, name, usual, move, wider] of [['left', 'operations', 15, 100, 1], ['right', 'io', 30, -100, 1]] as const) {
            const grip = page.getByTestId(`ColumnGrip-${side}`);
            const expected = usual + 100 / page.viewportSize().width * 100;
            await expect.poll(() => width(name)).toBeCloseTo(usual, 0);
            const box = await page.locator(`.${name}-column`).boundingBox();
            expect((await grip.boundingBox()).width).toBe(0);       // no gap between the columns
            const x = (side === 'left' ? box.x + box.width : box.x) + 3, y = box.y + 200;
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x + move / 2, y);
            await page.mouse.move(x + move, y);
            await page.mouse.up();
            await expect.poll(() => width(name)).toBeCloseTo(expected, 0);
            await page.reload();        // it is saved
            await expect(grip).toBeAttached({ timeout: 15000 });
            await expect.poll(() => width(name)).toBeCloseTo(expected, 0);
            await grip.focus();
            await grip.press(side === 'left' ? 'ArrowRight' : 'ArrowLeft');
            await expect.poll(() => width(name)).toBeCloseTo(expected + wider, 0);
            await grip.dispatchEvent('dblclick');
            await expect.poll(() => width(name)).toBeCloseTo(usual, 0);
        }
    });

    test("the baking delay is a slider, and its value is saved", async ({ page }) => {
        await choose_in_menu(page, 'Options');
        const delay = page.locator('input[name="delay"]');
        await expect(delay).toHaveAttribute('type', 'range');
        await delay.evaluate((element: HTMLInputElement) => {
            element.value = '300';
            element.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await expect.poll(() => stored(page, 'baking-delay')).toBe('300');
    });

});
