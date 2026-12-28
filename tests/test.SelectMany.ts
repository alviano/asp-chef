import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

test.describe('Selecting many ingredients', () => {
    test.describe.configure({ mode: 'parallel' });

    const common = { apply: true, stop: false, show: true, readonly: false, hide_header: false };
    const search = (id: string, options = {}) => ({ id, operation: 'Search Models', options: { ...common, rules: `r${id}.`, height: 100, number: 1, ...options } });
    const six = Array.from({ length: 6 }, (_, i) => search(`${i + 1}`));
    const line = { id: 'line', operation: 'Interceptor', options: common };

    async function open(page, json = {}) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('operations-order', 'name');
        });
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe: six, ...json })}%21`);
        await expect(page.getByTestId('Operation').first()).toBeVisible({ timeout: 15000 });
    }

    const bar = (page) => page.getByTestId('SelectionBar');
    const button = (page, name: string) => bar(page).getByRole('button', { name });
    const title = (page, number: number) => page.locator('#recipe_ingredients > *').nth(number - 1).locator('h5').first();
    const output = (page) => page.getByTestId('OutputPanel-textarea');
    const expect_order = (page, ...order: number[]) => expect(page.locator('#recipe_ingredients .cm-content')).toHaveText(order.map(i => `r${i}.`));
    async function expect_selected(page, ...numbers: number[]) {
        await expect(page.locator('.ingredient-selected')).toHaveCount(numbers.length);
        for (const [index, number] of numbers.entries()) {
            await expect(page.locator('.ingredient-selected').nth(index)).toContainText(`#${number}. `);
        }
    }

    test("Shift and the arrows select more, or fewer, from one end", async ({ page }) => {
        await open(page);
        await page.keyboard.press('3');
        await expect_selected(page, 3);
        await expect(bar(page)).toHaveCount(0);
        for (const [key, ...numbers] of [['ArrowDown', 3, 4], ['ArrowDown', 3, 4, 5], ['ArrowUp', 3, 4], ['ArrowUp', 3], ['ArrowUp', 2, 3], ['ArrowUp', 1, 2, 3], ['ArrowUp', 1, 2, 3]] as const) {
            await page.keyboard.press(`Shift+${key}`);
            await expect_selected(page, ...numbers);
        }
        await expect(bar(page)).toContainText('3 selected');
        await page.keyboard.press('ArrowDown');     // from the end that moves
        await expect_selected(page, 2);
        await expect(bar(page)).toHaveCount(0);
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('Escape');
        await expect_selected(page);
        await page.keyboard.press('Shift+ArrowDown');       // from the one used last
        await expect_selected(page, 3, 4);
    });

    test("Shift and a click on a title select until there", async ({ page }) => {
        await open(page);
        await title(page, 2).click();
        await title(page, 4).click({ modifiers: ['Shift'] });
        await expect_selected(page, 2, 3, 4);
        await title(page, 1).click({ modifiers: ['Shift'] });
        await expect_selected(page, 1, 2);
        await title(page, 3).click();
        await expect_selected(page, 3);
        await page.locator('.cm-content').nth(1).click();       // from the one in use
        await expect_selected(page);
        await title(page, 3).click({ modifiers: ['Shift'] });
        await expect_selected(page, 2, 3);
    });

    test("they move and are removed together, each time with one undo", async ({ page }) => {
        await open(page);
        const [up, down] = ['ControlOrMeta+Shift+ArrowUp', 'ControlOrMeta+Shift+ArrowDown'];
        await page.keyboard.press('2');
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press(down);
        await expect_order(page, 1, 4, 2, 3, 5, 6);
        await expect_selected(page, 3, 4);
        await page.keyboard.press(up);
        await page.keyboard.press(up);
        await page.keyboard.press(up);      // they are the first ones
        await expect_order(page, 2, 3, 1, 4, 5, 6);
        await page.keyboard.press('Shift+ArrowDown');       // the same end goes on
        await expect_selected(page, 1, 2, 3);
        await page.keyboard.press('Shift+ArrowUp');
        await page.keyboard.press('Shift+Backspace');
        await expect_order(page, 1, 4, 5, 6);
        await expect_selected(page, 1);
        await page.keyboard.press('ControlOrMeta+z');
        await expect_order(page, 2, 3, 1, 4, 5, 6);
        await page.keyboard.press('ControlOrMeta+z');
        await expect_order(page, 1, 2, 3, 4, 5, 6);
    });

    test("one of them is dragged, and the others go with it", async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 1700 });      // all of them are in view
        await open(page);
        await expect(output(page)).toContainText('r6.');
        await page.keyboard.press('2');
        await page.keyboard.press('Shift+ArrowDown');
        const drag = async (from: number, to: number) => {
            await page.waitForTimeout(700);     // the scroll and the animations are over
            const [a, b] = [await title(page, from).boundingBox(), await page.locator('#recipe_ingredients > *').nth(to - 1).boundingBox()];
            const x = a!.x + 40, y = a!.y + 10, end = b!.y + (from < to ? b!.height - 20 : 20);
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x, y + (from < to ? 12 : -12), { steps: 4 });
            await expect(page.locator('.dragged-many')).toHaveText('2 ingredients');
            await expect(bar(page)).toBeHidden();
            await expect(page.locator('#recipe_ingredients .ingredient-dragged-too')).toHaveCount(1);
            await page.mouse.move(x, end, { steps: 15 });
            await page.waitForTimeout(500);
            await page.mouse.up();
            await expect(page.locator('body')).not.toHaveClass(/dragging/);
        };
        await drag(3, 4);
        await expect_order(page, 1, 4, 2, 3, 5, 6);
        await expect_selected(page, 3, 4);
        await expect(output(page)).toContainText('r6.');
        await page.keyboard.press('ControlOrMeta+Shift+ArrowUp');       // the keys still work
        await expect_order(page, 1, 2, 3, 4, 5, 6);
        await drag(2, 1);
        await expect_order(page, 2, 3, 1, 4, 5, 6);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.getByTestId('TopBar')).toContainText('moved 2 ingredients');
        await expect_order(page, 1, 2, 3, 4, 5, 6);
    });

    test("a click on one of many selects only that one", async ({ page }) => {
        await open(page);
        await page.keyboard.press('2');
        await page.keyboard.press('Shift+ArrowDown');
        await title(page, 3).click();
        await expect_selected(page, 3);
        await page.keyboard.press('Shift+ArrowDown');
        await expect_selected(page, 3, 4);
        await page.locator('.cm-content').nth(2).click();
        await expect_selected(page);
    });

    test("they are skipped, used again and duplicated from the bar, and the keys still work", async ({ page }) => {
        await open(page);
        await page.keyboard.press('2');
        await page.keyboard.press('Shift+ArrowDown');
        await button(page, 'Skip').click();
        await expect(page.locator('#recipe_ingredients').getByText('Skipped', { exact: true })).toHaveCount(2);
        await expect(output(page)).not.toContainText('r2.');
        await expect_selected(page, 2, 3);
        await button(page, 'Use again').click();
        await expect(page.locator('#recipe_ingredients').getByText('Skipped', { exact: true })).toHaveCount(0);
        await button(page, 'Duplicate').click();
        await expect_order(page, 1, 2, 3, 2, 3, 4, 5, 6);
        await expect_selected(page, 4, 5);      // the copies
        await page.keyboard.press('Shift+ArrowDown');
        await expect_selected(page, 4, 5, 6);
        await button(page, 'Remove').click();
        await expect_order(page, 1, 2, 3, 5, 6);
    });

    test("they become one Recipe, with the same output, and an undo takes them back", async ({ page }) => {
        await open(page, { recipe: [search('1'), search('2'), line, search('3'), search('4', { stop: true }), search('5')] });
        await expect(output(page)).toContainText('r4.');
        await page.keyboard.press('2');
        for (let i = 0; i < 3; i++) {
            await page.keyboard.press('Shift+ArrowDown');
        }
        await expect(bar(page)).toContainText('3 selected');        // not the line
        await button(page, 'Group into a Recipe').click();
        await expect(title(page, 2)).toContainText('Recipe');
        await expect_selected(page, 2);
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(4);
        await expect(page.getByTestId('Interceptor')).toHaveCount(1);
        await expect(page.getByTestId('RecipePanel-stop')).toHaveCount(1);
        await expect(page.locator('#recipe_ingredients > *').nth(1)).toContainText('3 ingredients');
        await expect(page.getByTestId('Recipe-url')).toHaveValue(/^http:\/\/localhost:\d+\/#./);
        for (const [atom, there] of [['r2.', true], ['r3.', true], ['r4.', true], ['r5.', false]] as const) {
            await (there ? expect(output(page)) : expect(output(page)).not).toContainText(atom);
        }
        await page.keyboard.press('ControlOrMeta+z');
        await expect_order(page, 1, 2, 3, 4, 5);
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(6);
    });

    test("a Restore below still has the models of a Store in the group, and it is said", async ({ page }) => {
        const store = { id: 'st', operation: 'Store', options: { ...common, name: '' } };
        const restore = { id: 're', operation: 'Restore', options: { ...common, store: 'st', echo: false } };
        await open(page, { recipe: [search('1'), store, search('2'), restore] });
        await expect(output(page)).toContainText('r1.');
        await expect(output(page)).not.toContainText('r2.');
        await page.keyboard.press('1');
        await page.keyboard.press('Shift+ArrowDown');
        await button(page, 'Group into a Recipe').click();
        await expect(page.getByText('by Restore in #3')).toBeVisible();
        await expect(page.locator('#recipe_ingredients > *').first()).toContainText('2 ingredients');
        await expect(output(page)).toContainText('r1.');
        await expect(output(page)).not.toContainText('r2.');
    });

    test("new ingredients go above or below all of them", async ({ page }) => {
        await open(page);
        const palette = page.getByRole('dialog');
        await page.keyboard.press('2');
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('ControlOrMeta+k');
        await expect(palette).toContainText('after #3. Search Models');
        await page.keyboard.press('Escape');
        await expect(palette).toHaveCount(0);
        await page.keyboard.press('Escape');
        await page.keyboard.press('3');
        await page.keyboard.press('Shift+ArrowUp');
        await page.keyboard.press('ControlOrMeta+j');
        await expect(palette).toContainText('above #2. Search Models');
    });

    test("a closed group of hidden ingredients is selected with the others", async ({ page }) => {
        const hidden = (id: string) => ({ id, operation: 'Nop', options: { ...common, hide_header: true } });
        await open(page, { recipe: [search('1'), hidden('x'), hidden('y'), search('2')] });
        await expect(page.getByTestId('RecipePanel-hidden')).toContainText('2 hidden');
        await page.keyboard.press('1');
        await page.keyboard.press('Shift+ArrowDown');
        await expect(bar(page)).toContainText('3 selected (2 hidden)');
        await page.keyboard.press('Shift+ArrowUp');
        await expect(bar(page)).toHaveCount(0);
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('Shift+Backspace');
        await expect_order(page, 2);
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(1);
    });

    test("X skips what is selected, or the one used last, and uses it again", async ({ page }) => {
        await open(page);
        const skipped = page.locator('#recipe_ingredients').getByText('Skipped', { exact: true });
        await page.keyboard.press('x');     // nothing is selected
        await page.keyboard.press('2');
        await page.keyboard.press('x');
        await expect(skipped).toHaveCount(1);
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('x');
        await expect(skipped).toHaveCount(2);
        await page.keyboard.press('x');
        await expect(skipped).toHaveCount(0);
        await page.keyboard.press('Escape');
        await page.keyboard.press('x');
        await expect(skipped).toHaveCount(1);
        await page.keyboard.press('e');
        await page.keyboard.press('x');
        await page.keyboard.press('e');
        await expect(skipped).toHaveCount(1);
    });

    test("a group is ungrouped, from its menu or its button", async ({ page }) => {
        await open(page);
        for (const from of ['menu', 'button']) {
            await page.keyboard.press('2');
            await page.keyboard.press('Shift+ArrowDown');
            await button(page, 'Group into a Recipe').click();
            await expect(page.locator('#recipe_ingredients > *')).toHaveCount(5);
            await expect(page.locator('#recipe_ingredients > *').nth(1)).toContainText('2 ingredients');
            if (from === 'menu') {
                await page.getByTestId('IngredientHeader-menu').nth(1).click();
                await page.getByTestId('IngredientHeader-ungroup').click();
            } else {
                await page.getByRole('button', { name: 'Ungroup' }).click();
            }
            await expect_order(page, 1, 2, 3, 4, 5, 6);
            await expect_selected(page, 2, 3);
        }
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(5);
    });

    test("Explode skips the Recipe, and Implode uses it again", async ({ page }) => {
        await open(page, { recipe: [search('1'), { id: 'st', operation: 'Store', options: { ...common, name: '' } }, search('2'), { id: 're', operation: 'Restore', options: { ...common, store: 'st', echo: false } }] });
        await page.keyboard.press('1');
        await page.keyboard.press('Shift+ArrowDown');
        await button(page, 'Group into a Recipe').click();
        await expect(page.locator('#recipe_ingredients > *').first()).toContainText('2 ingredients');
        await page.getByRole('button', { name: 'Explode' }).click();
        await expect_selected(page, 2, 3);
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(5);
        const skipped = page.locator('#recipe_ingredients').getByText('Skipped', { exact: true });
        await expect(skipped).toHaveCount(1);
        await expect(output(page)).toContainText('r1.');        // the Store is the one that Restore uses
        await expect(output(page)).not.toContainText('r2.');
        await page.getByTestId('Recipe-number-of-ingredients-to-implode').fill('2');
        await page.getByRole('button', { name: 'Implode' }).click();
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(3);
        await expect(skipped).toHaveCount(0);
        await expect(output(page)).toContainText('r1.');
        await expect(output(page)).not.toContainText('r2.');
    });

    test("a Recipe that renames predicates is not ungrouped", async ({ page }) => {
        const nested = { id: 'n', operation: 'Recipe', options: { ...common, name: '', locked: false, predicate_mapping: [['p', 'a']], url: `http://localhost/#${compress({ version: 2, recipe: [search('1')] })}!` } };
        await open(page, { recipe: [nested] });
        await page.getByRole('button', { name: 'Ungroup' }).click();
        await expect(page.getByText('remove its predicate mapping first')).toBeVisible();
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(1);
    });

    test("they are copied, cut and pasted with the keys", async ({ page }) => {
        await open(page);
        await page.keyboard.press('2');
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('ControlOrMeta+c');
        await expect(page.getByText('2 ingredients copied')).toBeVisible();
        await page.keyboard.press('5');
        await page.keyboard.press('ControlOrMeta+v');
        await expect_order(page, 1, 2, 3, 4, 5, 2, 3, 6);
        await expect_selected(page, 6, 7);
        await page.keyboard.press('ControlOrMeta+x');
        await expect_order(page, 1, 2, 3, 4, 5, 6);
        await page.keyboard.press('1');
        await page.keyboard.press('ControlOrMeta+v');
        await expect_order(page, 1, 2, 3, 2, 3, 4, 5, 6);
        await expect(page.getByRole('dialog')).toHaveCount(0);      // no question
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.getByTestId('TopBar')).toContainText('pasted 2 ingredients');
        await expect_order(page, 1, 2, 3, 4, 5, 6);
    });

    // with the real clipboard: Firefox empties that of the events made by a script
    async function paste(page, text: string) {
        await page.evaluate((text) => {
            const field = document.body.appendChild(document.createElement('textarea'));
            field.id = 'to-copy';
            field.value = text;
            field.select();
        }, text);
        await page.keyboard.press('ControlOrMeta+c');
        await page.evaluate(() => document.getElementById('to-copy').remove());
        await page.keyboard.press('Escape');
        await page.keyboard.press('1');
        await page.keyboard.press('ControlOrMeta+v');
    }

    test("the ingredients of a link are added only if the user agrees", async ({ page }) => {
        await open(page, { recipe: six.slice(0, 2) });
        const link = `https://example.org/v2/#${compress({ version: 2, input: ['secret.'], recipe: [search('7'), { id: 'u', operation: '<b>Any text</b>', options: common }] })}%21`;
        const question = page.getByRole('dialog');
        await paste(page, link);
        await expect(question).toContainText('Add 2 ingredients from a link?');
        await expect(question).toContainText('Operations: Search Models, unknown. The input of the link is not added.');
        await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(question).toHaveCount(0);
        await expect_order(page, 1, 2);
        await paste(page, link);
        await question.getByRole('button', { name: 'Add the ingredients' }).click();
        await expect_order(page, 1, 7, 2);
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(4);
        await expect(page.getByTestId('InputPanel-textarea')).not.toContainText('secret');
    });

    test("a link is added as one Recipe, if the user prefers it", async ({ page }) => {
        await open(page, { recipe: six.slice(0, 2) });
        const recipe = `${compress({ version: 2, input: ['secret.'], recipe: [search('7'), search('8')] })}!`;
        const url = page.getByTestId('Recipe-url');
        for (const [link, saved] of [[`https://example.org/#${recipe}`, `https://example.org/#${recipe}`], [`https://example.org/open#${compress({ input: 'b.' })};${recipe}`, undefined]]) {
            await paste(page, link);
            await page.getByRole('dialog').getByRole('button', { name: 'Add as one Recipe' }).click();
            await expect(title(page, 2)).toContainText('Recipe');
            await expect_selected(page, 2);
            await (saved ? expect(url).toHaveValue(saved) : expect(url).not.toHaveValue(/;/));
            await expect(page.locator('#recipe_ingredients > *').nth(1)).toContainText('2 ingredients');
            for (const atom of ['r1.', 'r7.', 'r8.', 'r2.']) {
                await expect(output(page)).toContainText(atom);
            }
            await expect(output(page)).not.toContainText('secret');
            await page.keyboard.press('Shift+Backspace');
            await expect(page.locator('#recipe_ingredients > *')).toHaveCount(2);
        }
    });

    test("other texts are not pasted, and fields have their own clipboard", async ({ page }) => {
        await open(page, { recipe: six.slice(0, 2) });
        await paste(page, 'some text');
        await expect(page.getByText('Nothing to paste here')).toBeVisible();
        await paste(page, 'https://example.org/#broken!');
        await expect(page.getByText('Cannot paste the ingredients')).toBeVisible();
        await page.keyboard.press('1');
        await page.keyboard.press('ControlOrMeta+c');
        await expect(page.getByText('Ingredient copied')).toBeVisible();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('ControlOrMeta+x');
        await expect(page.locator('#recipe_ingredients .cm-content').first()).not.toContainText('r1.');
        await page.keyboard.press('ControlOrMeta+v');
        await expect_order(page, 1, 2);
    });

    test("ingredients that were cut are still used by the others, after they are pasted", async ({ page }) => {
        const store = { id: 'st', operation: 'Store', options: { ...common, name: '' } };
        const restore = { id: 're', operation: 'Restore', options: { ...common, store: 'st', echo: false } };
        await open(page, { recipe: [store, search('1'), search('2'), restore] });
        await expect(output(page)).not.toContainText('r1.');
        await page.keyboard.press('1');
        await page.keyboard.press('ControlOrMeta+x');
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(3);
        await page.keyboard.press('1');
        await page.keyboard.press('ControlOrMeta+v');
        await expect(page.locator('#recipe_ingredients > *')).toHaveCount(4);
        await expect(output(page)).toContainText('r1.');
        await expect(output(page)).not.toContainText('r2.');
    });

    test("not if editing is not allowed", async ({ page }) => {
        await open(page);
        await page.keyboard.press('2');
        await page.keyboard.press('e');
        await page.keyboard.press('Shift+ArrowDown');
        await expect(page.locator('.ingredient-selected')).toHaveCount(1);
        await expect(bar(page)).toHaveCount(0);
    });
});
