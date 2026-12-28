import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

test.describe('Selecting ingredients with the keyboard', () => {
    test.describe.configure({ mode: 'parallel' });

    const common = { apply: true, stop: false, show: true, readonly: false, hide_header: false };
    const search = (id: string) => ({ id, operation: 'Search Models', options: { ...common, rules: `r${id}.`, height: 100, number: 1 } });
    const twelve = Array.from({ length: 12 }, (_, i) => search(`${i + 1}`));

    async function open(page, json = {}) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('operations-order', 'name');
        });
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe: twelve, ...json })}%21`);
        await expect(page.getByTestId('TopBar')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('Operation').first()).toBeVisible();
    }

    const selected = (page) => page.locator('.ingredient-selected');
    // Esc does not scroll: the title can be out of view
    const expect_selected = async (page, number: number, title = true) => {
        await expect(selected(page)).toHaveCount(1);
        await expect(selected(page)).toContainText(`#${number}. `);
        await expect(title ? selected(page).locator('h5').first() : selected(page)).toBeInViewport();
    };

    test("next, previous, by number, above and below", async ({ page }) => {
        await open(page);
        const jump = page.getByTestId('SelectionKeys-jump');
        await expect(selected(page)).toHaveCount(0);
        for (const [key, number] of [['g', 1], ['k', 2], ['k', 3], ['j', 2], ['j', 1], ['j', 1], ['7', 7], ['k', 8]] as const) {
            await page.keyboard.press(key);
            await expect_selected(page, number);
        }
        await page.keyboard.press('1');
        await expect(jump).toContainText('#1. Search Models');
        await page.keyboard.press('2');
        await expect_selected(page, 12);
        await expect(jump).toHaveCount(0);
        await page.keyboard.press('1');     // and a pause
        await expect_selected(page, 1);
        await page.keyboard.press('+');
        await expect(jump).toContainText('How many below?');
        await page.keyboard.press('3');
        await expect_selected(page, 4);
        await page.keyboard.press('-');
        await page.keyboard.press('1');
        await expect(jump).toContainText('#3. Search Models');
        await page.keyboard.press('Enter');
        await expect_selected(page, 3);
        await page.keyboard.press('-');
        await page.keyboard.press('Escape');
        await expect(jump).toHaveCount(0);
        await expect_selected(page, 3);
        await page.keyboard.press('Escape');
        await expect(selected(page)).toHaveCount(0);
        await page.keyboard.press('g');     // the last one
        await expect_selected(page, 3);
    });

    test("the arrows go to the previous and to the next if an ingredient is selected, else they scroll", async ({ page }) => {
        await open(page);
        const scroll_top = () => page.locator('#recipe_panel_column').evaluate(element => element.scrollTop);
        await page.keyboard.press('ArrowDown');
        await expect.poll(scroll_top).toBeGreaterThan(0);
        await expect(selected(page)).toHaveCount(0);
        await page.keyboard.press('ArrowUp');
        await expect.poll(scroll_top).toBe(0);
        for (const [key, number] of [['g', 1], ['ArrowDown', 2], ['ArrowDown', 3], ['k', 4], ['ArrowUp', 3], ['ArrowUp', 2], ['ArrowUp', 1], ['ArrowUp', 1]] as const) {
            await page.keyboard.press(key);
            await expect_selected(page, number);
        }
        await page.keyboard.press('Escape');    // only the outline: they scroll again
        await page.waitForTimeout(700);     // the scroll to the selected one is over
        const before = await scroll_top();
        await page.keyboard.press('ArrowDown');
        await expect.poll(scroll_top).toBeGreaterThan(before);
        await expect(selected(page)).toHaveCount(0);
    });

    test("Ctrl Shift and the arrows move the selected ingredient", async ({ page }) => {
        await open(page, { recipe: twelve.slice(0, 4) });
        const rules = page.locator('#recipe_ingredients .cm-content');
        const expect_order = (...order: number[]) => expect(rules).toHaveText(order.map(i => `r${i}.`));
        const [up, down] = ['ControlOrMeta+Shift+ArrowUp', 'ControlOrMeta+Shift+ArrowDown'];
        await expect_order(1, 2, 3, 4);
        await page.keyboard.press(down);        // nothing is selected
        await page.keyboard.press('2');
        await page.keyboard.press(down);
        await expect_order(1, 3, 2, 4);
        await expect_selected(page, 3);
        await page.keyboard.press(down);
        await page.keyboard.press(down);        // it is the last one
        await expect_order(1, 3, 4, 2);
        await expect_selected(page, 4);
        await page.keyboard.press('ControlOrMeta+z');       // one move
        await expect_order(1, 3, 2, 4);
        await page.keyboard.press('ControlOrMeta+z');
        await expect_order(1, 2, 3, 4);
        await page.keyboard.press('2');
        await page.keyboard.press('Escape');    // only the outline
        await page.keyboard.press(up);
        await page.keyboard.press(up);          // it is the first one
        await expect_order(2, 1, 3, 4);
        await expect_selected(page, 1);
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText('r2.');

        const select_text = (on: boolean) => page.evaluate((on) => on ? document.getSelection().selectAllChildren(document.querySelector('.ingredient-name'))
            : document.getSelection().removeAllRanges(), on);
        await select_text(true);    // the keys are for the text
        await page.keyboard.press(down);
        await expect_order(2, 1, 3, 4);
        await select_text(false);

        await page.keyboard.press('Enter');     // not from a field
        await expect(rules.first()).toBeFocused();
        await page.keyboard.press(down);
        await expect_order(2, 1, 3, 4);
        await page.keyboard.press('Escape');
        await expect_selected(page, 1);
        await page.keyboard.press('e');         // editing is not allowed
        await page.keyboard.press(down);
        await page.keyboard.press('e');
        await expect_order(2, 1, 3, 4);
    });

    test("Enter edits the selected ingredient, Esc goes back to it, and the other shortcuts work", async ({ page }) => {
        await open(page);
        await page.keyboard.press('2');
        await page.keyboard.press('Enter');
        const editor = page.getByTestId('Operation').nth(1).locator('.cm-content');
        await expect(editor).toBeFocused();
        await expect(selected(page)).toHaveCount(0);
        await page.keyboard.type('7j ');
        await expect(editor).toContainText('7j ');
        await expect(editor.locator('.cm-line')).toHaveCount(1);        // Enter is not in the text
        await page.keyboard.press('Escape');
        await expect_selected(page, 2, false);
        await page.keyboard.press('ArrowLeft');
        await expect(page.getByTestId('OperationsPanel-list')).toBeHidden();
        await expect_selected(page, 2, false);
        await page.getByTestId('Operation').nth(3).locator('.cm-content').click();
        await expect(selected(page)).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect_selected(page, 4, false);
    });

    test("Ctrl K adds after the selected ingredient, and goes on from the new one", async ({ page }) => {
        await open(page);
        const names = page.getByTestId('Operation').locator('h5').filter({ hasText: '#' });
        await page.keyboard.press('2');
        for (const operation of ['union', 'nop']) {
            await page.keyboard.press('ControlOrMeta+k');
            await expect(page.getByTestId('Palette-search')).toBeFocused();
            await page.keyboard.type(operation);
            await page.keyboard.press('Enter');
            await expect(page.getByTestId('Palette-search')).toHaveCount(0);
        }
        await expect(names.nth(2)).toContainText('#3. Union');
        await expect(names.nth(3)).toContainText('#4. Nop');
        await expect_selected(page, 4);
        await page.keyboard.press('j');
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('Operation').nth(2).locator('.cm-content')).toBeFocused();
    });

    test("the keys of the recipe come first, and J and K skip what shows nothing", async ({ page }) => {
        const hidden = (id: string) => ({ id, operation: 'Nop', options: { ...common, show: false, hide_header: true } });
        await open(page, { recipe: [search('1'), hidden('2'), hidden('3'), hidden('4'), search('5'),
            { id: 'k', operation: 'Keybinding', options: { ...common, key: 'g', case_sensitive: false, output_predicate: '__key__' } }] });
        await expect(page.getByTestId('RecipePanel-hidden')).toContainText('3 hidden ingredients', { timeout: 15000 });
        await page.keyboard.press('g');
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText('__key__', { timeout: 15000 });
        await expect(selected(page)).toHaveCount(0);
        await page.keyboard.press('1');
        await expect_selected(page, 1);
        await page.keyboard.press('k');
        await expect(selected(page)).toContainText('3 hidden ingredients');
        await page.keyboard.press('k');
        await expect_selected(page, 5);
    });

    test("below the recipe there are the keys useful now, with the inline help", async ({ page }) => {
        await open(page, { recipe: [search('1'), search('2')] });
        const hints = page.getByTestId('ShortcutHints');
        await expect(hints).toContainText('select an ingredient', { timeout: 15000 });
        const second = page.getByTestId('IngredientGap').nth(1);
        const count = page.getByTestId('ModelCount').first();
        await expect(count).toBeVisible();
        const place = await page.getByTestId('Operation').nth(1).boundingBox(), place_of_count = await count.boundingBox();
        await page.keyboard.press('g');         // now below the ingredient, and nothing moves
        const [left, right] = ['left', 'right'].map(side => page.getByTestId('IngredientGap').first().getByTestId(`ShortcutHints-${side}`));
        await expect(left).toContainText('previous, next');
        await expect(right).toContainText('add above, after it');
        await expect(right).toContainText('remove');
        await expect(hints).toHaveCount(0);
        expect(await page.getByTestId('Operation').nth(1).boundingBox()).toEqual(place);
        expect(await count.boundingBox()).toEqual(place_of_count);
        await page.getByTestId('IngredientGap').first().hover();        // the buttons are there
        await expect(right).toHaveCSS('opacity', '0');
        await page.keyboard.press('k');
        await expect(second.getByTestId('ShortcutHints-left')).toContainText('previous, next');
        await expect(left).toHaveCount(0);
        await page.keyboard.press('Enter');
        await expect(second.getByTestId('ShortcutHints-left')).toContainText('back to the ingredient');
        await page.getByTestId('InputPanel').locator('.cm-content').click();
        await expect(hints).toContainText('leave the field');
        await page.getByTestId('OperationsDetail-search').click();
        await expect(hints).toContainText('go to the recipe');
        await expect(page.locator('.ingredient-left')).toHaveCount(0);
        await page.keyboard.press('Escape');        // they stay with the ingredient used last, also if it is not selected
        const again = second.getByTestId('ShortcutHints-left');
        await expect(again).toContainText('select it again');
        await expect(page.locator('.ingredient-left')).toContainText('#2. Search Models');
        await page.keyboard.press('g');
        await expect_selected(page, 2, false);
        await expect(page.locator('.ingredient-left')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(selected(page)).toHaveCount(0);
        await expect(again).toContainText('select it again');
        await expect(second.getByTestId('ShortcutHints-right')).toContainText('add above, after it');
        await expect(second.getByTestId('ShortcutHints-right')).toContainText('remove');
        for (const [key, where] of [['k', 'after'], ['j', 'above']]) {      // also they work from there
            await page.keyboard.press(`ControlOrMeta+${key}`);
            await expect(page.getByTestId('Palette-place')).toContainText(`${where} #2.`);
            await page.keyboard.press('Escape');
            await expect(again).toContainText('select it again');
        }
        await page.keyboard.press('j');     // from there, without G
        await expect_selected(page, 1);
        await page.keyboard.press('Escape');
        await page.keyboard.press('k');
        await expect_selected(page, 2, false);
        await page.keyboard.press('Escape');
        await expect(again).toContainText('select it again');
        await expect(hints).toHaveCount(0);
        await page.keyboard.press('h');
        await expect(again).toHaveCount(0);
        await expect(page.locator('.ingredient-left')).toHaveCount(0);
        await page.keyboard.press('h');
        await expect(again).toHaveCount(1);
        await page.keyboard.press('e');     // editing is not allowed
        await expect(again).toHaveCount(0);
    });

    test("Ctrl J adds above the selected ingredient", async ({ page }) => {
        await open(page);
        const names = page.getByTestId('Operation').locator('h5').filter({ hasText: '#' });
        const place = page.getByTestId('Palette-place');
        await page.keyboard.press('3');
        await page.keyboard.press('ControlOrMeta+j');
        await expect(place).toContainText('above #3.');
        await page.keyboard.press('ControlOrMeta+j');       // still there
        await expect(place).toContainText('above #3.');
        await page.keyboard.press('ControlOrMeta+k');
        await expect(place).toContainText('after #3.');
        await page.keyboard.press('ControlOrMeta+j');
        await expect(place).toContainText('above #3.');
        await page.keyboard.type('nop');
        await page.keyboard.press('Enter');
        await expect(names.nth(2)).toContainText('#3. Nop');
        await expect_selected(page, 3);
        await page.keyboard.press('ControlOrMeta+j');       // on, from the new one
        await expect(place).toContainText('above #3. Nop');
    });

    test("the recipe goes to an ingredient added from the list, and says how to select it", async ({ page }) => {
        await open(page);
        const filter = page.getByTestId('OperationsDetail-search'), items = page.locator('#recipe_ingredients > *');
        await filter.fill('nop');
        await filter.press('Enter');
        await expect(items).toHaveCount(13);
        await expect(items.last().locator('h5').first()).toBeInViewport();
        await expect(filter).toBeFocused();         // to add others
        await expect(selected(page)).toHaveCount(0);
        const added = page.locator('.ingredient-added');
        await expect(added).toContainText('#13. Nop');
        await expect(added.getByTestId('ShortcutHints-left')).toContainText('edit the new ingredient');
        await page.keyboard.press('Escape');
        await expect(added.getByTestId('ShortcutHints-left')).toContainText('select the new ingredient');
        await page.keyboard.press('g');
        await expect_selected(page, 13);
        await expect(added).toHaveCount(0);

        // with a click it is selected at once
        await filter.fill('search models');
        await page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Search Models' }).click();
        await expect_selected(page, 14);
        await page.keyboard.press('Enter');
        await expect(items.last().locator('.cm-content')).toBeFocused();
    });

    test("the keys are below the ingredient also with the line of new ingredients, or after a click on the title", async ({ page }) => {
        await open(page, { recipe: [search('1'), search('2'), { id: 'x', operation: 'Interceptor', options: common }, search('4')] });
        const filter = page.getByTestId('OperationsDetail-search'), line = page.getByTestId('Interceptor'), end = page.getByTestId('ShortcutHints');
        await page.keyboard.press('2');
        await expect_selected(page, 2);
        const place = await line.boundingBox();
        await expect(line.getByTestId('ShortcutHints-left')).toContainText('previous, next');
        await expect(end).toHaveCount(0);
        await page.keyboard.press('k');
        await page.keyboard.press('k');
        await expect_selected(page, 4);
        await expect(line.getByTestId('ShortcutHints-left')).toHaveCount(0);
        expect((await line.boundingBox())!.height).toBeCloseTo(place!.height, 1);

        await filter.fill('nop');       // it is added above the line
        await filter.press('Enter');
        await expect(line).toContainText('#4.');
        await expect(line.getByTestId('ShortcutHints-left')).toContainText('edit the new ingredient');

        await page.locator('#recipe_ingredients > *').first().locator('.cm-content').click();
        await expect(page.getByTestId('IngredientGap').first().getByTestId('ShortcutHints-left')).toContainText('back to the ingredient');
        await page.locator('#recipe_ingredients > *').nth(1).locator('h5').first().click();
        await expect_selected(page, 2);
        await expect(page.getByTestId('IngredientGap').nth(1).getByTestId('ShortcutHints-left')).toContainText('previous, next');
    });

    test("Esc twice, at once, leaves the field and selects nothing", async ({ page }) => {
        await open(page);
        const editor = page.getByTestId('Operation').nth(1).locator('.cm-content');
        for (let i = 0; i < 5; i++) {
            await editor.click();
            await editor.evaluate(element => {
                for (const target of [element, document.body]) {
                    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
                }
            });
            await expect(page.locator('.ingredient-left')).toContainText('#2. Search Models');
            await expect(selected(page)).toHaveCount(0);
        }
    });

    test("J is shaded on the first ingredient, K on the last one", async ({ page }) => {
        await open(page, { recipe: twelve.slice(0, 3) });
        const shaded = page.getByTestId('ShortcutHints-left').locator('.nowhere');
        await page.keyboard.press('1');
        await expect(shaded).toHaveText(['J']);
        await page.keyboard.press('k');
        await expect_selected(page, 2);
        await expect(page.getByTestId('ShortcutHints-left')).toContainText('previous, next');
        await expect(shaded).toHaveCount(0);
        await page.keyboard.press('k');
        await expect(shaded).toHaveText(['K']);
        await page.keyboard.press('Escape');        // also if it is not selected anymore
        await expect(page.getByTestId('ShortcutHints-left')).toContainText('select it again');
        await expect(shaded).toHaveText(['K']);
        await page.keyboard.press('Shift+Backspace');
        await page.keyboard.press('Shift+Backspace');
        await expect(shaded).toHaveText(['J', 'K']);
    });

    test("Shift+Backspace removes the selected ingredient, or the one used last, and goes on", async ({ page }) => {
        await open(page, { recipe: twelve.slice(0, 4) });
        const items = page.locator('#recipe_ingredients > *'), rules = selected(page).locator('.cm-content');
        await page.keyboard.press('Shift+Backspace');       // nothing was used
        await page.keyboard.press('2');
        await page.keyboard.press('Backspace');
        await expect_selected(page, 2);
        await expect(items).toHaveCount(4);
        await page.keyboard.press('Shift+Backspace');
        await expect(items).toHaveCount(3);
        await expect_selected(page, 2);
        await expect(rules).toContainText('r3.');
        await page.keyboard.press('Escape');                // only the outline
        await page.keyboard.press('Shift+Backspace');
        await expect(items).toHaveCount(2);
        await expect(rules).toContainText('r4.');
        await page.keyboard.press('Shift+Backspace');       // the last one: the one above is selected
        await expect(items).toHaveCount(1);
        await expect_selected(page, 1);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(items).toHaveCount(2);

        await items.first().locator('.cm-content').click();     // in a field it removes text
        await page.keyboard.press('End');
        await page.keyboard.press('Shift+Backspace');
        await expect(items.first().locator('.cm-content')).toHaveText('r1');
        await expect(items).toHaveCount(2);
    });

    test("Ctrl+Z undoes one removal, also of two that are very quick", async ({ page }) => {
        await open(page, { recipe: twelve.slice(0, 4) });
        const items = page.locator('#recipe_ingredients > *');
        await page.keyboard.press('2');
        await expect_selected(page, 2);
        await page.evaluate(async () => {       // the second key comes before any timer
            for (let i = 0; i < 2; i++) {
                document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', shiftKey: true, bubbles: true, cancelable: true }));
                for (let j = 0; j < 50; j++) {
                    await Promise.resolve();
                }
            }
        });
        await expect(items).toHaveCount(2);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(items).toHaveCount(3);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(items).toHaveCount(4);
    });

    test("Shift+Backspace twice does not remove the line of new ingredients", async ({ page }) => {
        await open(page, { recipe: [search('1'), search('2'), { id: 'x', operation: 'Interceptor', options: common }, search('4')] });
        const items = page.locator('#recipe_ingredients > *');
        await page.keyboard.press('2');
        await expect_selected(page, 2);
        await page.keyboard.press('Shift+Backspace');
        await expect(items).toHaveCount(3);
        await expect_selected(page, 3);
        await page.keyboard.press('Shift+Backspace');
        await expect(items).toHaveCount(2);
        await expect_selected(page, 1);
        await expect(page.getByTestId('Interceptor')).toHaveCount(1);
    });

    test("in an empty recipe, how to start", async ({ page }) => {
        await open(page, { recipe: [search('1')] });
        await page.getByRole('button', { name: 'Recipe menu' }).click();
        await page.getByRole('menuitem', { name: 'Remove all ingredients' }).click();
        await expect(page.getByTestId('ShortcutHints')).toContainText('add the first ingredient');
        await page.keyboard.press('ControlOrMeta+z');
        await expect_selected(page, 1);
    });
});
