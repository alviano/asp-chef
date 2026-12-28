import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';
import {choose_in_menu, TestRecipe, with_d_test_elements} from "./utils.js";

// the buttons in the header of an ingredient (browser only: they edit the recipe in the page)
test.describe("Ingredient header", () => {
    let recipe;
    let page;

    // the ingredient at the given position (the text of its header starts with #index.)
    function ingredient(index: number) {
        return page.getByTestId('Operation').nth(index - 1);
    }

    async function click(index: number, button: string) {
        if (['skip', 'stop'].includes(button)) {
            await ingredient(index).hover();
            await ingredient(index).getByTestId(`IngredientHeader-${button}`).click();
        } else {
            await ingredient(index).getByTestId('IngredientHeader-menu').click();
            await page.getByTestId(`IngredientHeader-${button}`).click();
        }
    }

    // the output in the page (recipe.output also opens the recipe in /headless, leaving the page)
    async function expect_output(output: string) {
        await recipe.complete_baking();
        await with_d_test_elements(page.getByTestId("OutputPanel-textarea"), async location => {
            await expect(location.locator('.d-test')).toHaveText(output, { timeout: 5000 });
        });
    }

    async function expect_ingredients(...operations: string[]) {
        await expect(page.getByTestId('Operation')).toHaveCount(operations.length);
        for (const [index, operation] of operations.entries()) {
            await expect(ingredient(index + 1).getByText(`#${index + 1}. ${operation}`)).toBeVisible();
        }
    }

    // #1 keeps a, #2 adds c if a: the output is a. c.
    test.beforeEach(async ({ page: the_page }) => {
        page = the_page;
        recipe = await TestRecipe.create(page);
        await recipe.input(`a. b.`);
        await recipe.select_predicates('a');
        await recipe.search_models(`c :- a.`);
    });

    test("the recipe as built", async () => {
        await expect_ingredients('Select Predicates', 'Search Models');
        await recipe.output(`a. c.`);
    });

    test("remove", async () => {
        await click(1, 'remove');
        await expect_ingredients('Search Models');
        await recipe.output(`a. b. c.`);
    });

    test("remove with Shift, and undo", async () => {
        const menu = (index: number) => ingredient(index).getByTestId('IngredientHeader-menu');
        const bin = (index: number) => ingredient(index).getByTestId('IngredientHeader-shift-remove');
        const undo = page.getByTestId('TopBar-undo');

        await menu(1).hover();
        await expect(bin(1)).toBeHidden();
        const place = await menu(1).boundingBox();
        await page.keyboard.down('Shift');
        await expect(bin(1)).toBeVisible();
        expect(await bin(1).boundingBox()).toEqual(place);      // nothing moves under the pointer
        await expect(bin(2)).toBeVisible();                     // also where the pointer is not
        await page.keyboard.up('Shift');
        await expect(bin(1)).toBeHidden();
        await expect(bin(2)).toBeHidden();

        // two in a row, without moving the pointer
        await page.keyboard.down('Shift');
        await page.mouse.down();
        await page.mouse.up();
        await expect_ingredients('Search Models');
        await expect(page.getByTestId('UndoNotice')).toContainText('Removed #1. Select Predicates');
        await expect(bin(1)).toBeVisible();
        await expect.poll(async () => (await bin(1).boundingBox())?.y).toBe(place.y);   // after the animation
        await page.mouse.down();
        await page.mouse.up();
        await expect_ingredients();
        await page.keyboard.up('Shift');

        // back in their places, with their options
        await undo.click();
        await expect_ingredients('Search Models');
        await undo.click();
        await expect_ingredients('Select Predicates', 'Search Models');
        await expect(page.getByTestId('UndoNotice')).toContainText('Undone: removed #1. Select Predicates');
        await recipe.output(`a. c.`);
    });

    test("Ctrl+Z undoes the changes of the ingredients one at a time, and Ctrl+Shift+Z does them again", async () => {
        const notice = page.getByTestId('UndoNotice');
        await click(2, 'move-up');
        await expect_ingredients('Search Models', 'Select Predicates');
        await click(1, 'duplicate');
        await click(3, 'remove');
        await expect_ingredients('Search Models', 'Search Models');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(notice).toContainText('Undone: removed #3. Select Predicates');
        await expect_ingredients('Search Models', 'Search Models', 'Select Predicates');
        await page.keyboard.press('ControlOrMeta+z');
        await expect_ingredients('Search Models', 'Select Predicates');
        await page.keyboard.press('ControlOrMeta+z');
        await expect_ingredients('Select Predicates', 'Search Models');
        await expect_output(`a. c.`);
        await page.keyboard.press('ControlOrMeta+Shift+z');
        await expect_ingredients('Search Models', 'Select Predicates');
        await page.getByTestId('TopBar-undo').click();
        await expect_ingredients('Select Predicates', 'Search Models');
    });

    test("Ctrl+Z in a field is for its text, elsewhere what was written there is one step", async () => {
        await click(2, 'skip');
        await expect_output(`a.`);
        const rules = ingredient(2).getByRole('textbox').first();
        await rules.fill('d :- a.');
        await rules.press('ControlOrMeta+z');
        await expect(rules).not.toHaveValue('d :- a.');
        await expect(page.getByTestId('UndoNotice')).toHaveCount(0);
        await rules.fill('e :- a.');
        await expect(rules).toHaveValue('e :- a.');
        await rules.press('End');
        await rules.pressSequentially(' f :- a.');
        await page.keyboard.press('Escape');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.getByTestId('UndoNotice')).toContainText('Undone: edited #2. Search Models');
        await expect(rules).not.toHaveValue(/[ef] :- a/);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.getByTestId('UndoNotice')).toContainText('Undone: skipped #2. Search Models');
        await page.keyboard.press('ControlOrMeta+Shift+z');
        await page.keyboard.press('ControlOrMeta+Shift+z');
        await page.keyboard.press('ControlOrMeta+z');
        await page.keyboard.press('ControlOrMeta+z');
        await page.keyboard.press('ControlOrMeta+Shift+z');
        await page.keyboard.press('ControlOrMeta+Shift+z');
        await expect(rules).toHaveValue('e :- a. f :- a.');
    });

    test("the buttons to undo are always there, in the same place, and nothing covers the page", async () => {
        const [undo, redo] = [page.getByTestId('TopBar-undo'), page.getByTestId('TopBar-redo')];
        await expect_output(`a. c.`);
        await expect(redo).toHaveAttribute('aria-disabled', 'true');
        const place = await undo.boundingBox();
        await click(1, 'remove');
        await expect(undo).toHaveAttribute('title', /^Undo: removed #1. Select Predicates/);
        const [notice, bar] = [await page.getByTestId('UndoNotice').boundingBox(), await page.getByTestId('TopBar').boundingBox()];
        expect(notice.y + notice.height).toBeLessThanOrEqual(bar.y + bar.height);
        await undo.click();
        await expect_ingredients('Select Predicates', 'Search Models');
        await expect(redo).toHaveAttribute('title', /^Redo: removed #1. Select Predicates/);
        await expect_output(`a. c.`);
        expect(await undo.boundingBox()).toEqual(place);
        await redo.click();
        await expect_ingredients('Search Models');
        await undo.click();

        // also what is being written, with the focus still there
        const rules = ingredient(2).getByRole('textbox').first(), before = await rules.inputValue();
        await rules.fill('z.');
        await expect(undo).toHaveAttribute('title', /^Undo: what you are writing/);
        await undo.click();
        await expect(rules).toHaveValue(before);
        await expect(page.getByTestId('UndoNotice')).toHaveCount(0, { timeout: 15000 });
        await expect(undo).toBeVisible();
    });

    test("a long press on undo lists the changes: many are undone at once, and done again", async () => {
        const [undo, redo, list] = [page.getByTestId('TopBar-undo'), page.getByTestId('TopBar-redo'), page.getByTestId('UndoList')];
        const entries = list.getByRole('menuitem');
        await expect_output(`a. c.`);
        await click(2, 'skip');
        await click(1, 'duplicate');
        await click(2, 'remove');
        await expect_ingredients('Select Predicates', 'Search Models');
        await expect(undo).toHaveAttribute('title', /Hold it/);

        await undo.click({ delay: 700 });       // it only opens the list
        await expect(entries.first()).toHaveText('Removed #2. Select Predicates');
        await expect_ingredients('Select Predicates', 'Search Models');
        await page.screenshot({ path: 'test-results/undo-list-first.png' });
        await entries.nth(2).hover();
        await expect(list).toContainText('Undo 3 changes');
        await expect(list.locator('.marked')).toHaveCount(3);
        await page.screenshot({ path: 'test-results/undo-list.png' });
        await entries.nth(2).click();
        await expect(list).toHaveCount(0);
        await expect(page.getByTestId('UndoNotice')).toHaveText('Undone: 3 changes');
        await expect_ingredients('Select Predicates', 'Search Models');
        await expect_output(`a. c.`);           // no longer skipped

        await redo.click({ button: 'right' });
        await expect(entries).toHaveText([/^Skipped #2/, /^Added|^Duplicated/, /^Removed #2/]);
        await page.keyboard.press('ArrowDown');
        await expect(list).toContainText('Redo 2 changes');
        await page.keyboard.press('Enter');
        await expect_ingredients('Select Predicates', 'Select Predicates', 'Search Models');
        await expect(redo).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(entries).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(list).toHaveCount(0);
        await undo.click({ delay: 700 });
        await page.mouse.click(400, 600);
        await expect(list).toHaveCount(0);
        await expect_ingredients('Select Predicates', 'Select Predicates', 'Search Models');
    });

    test("the list to undo has what was just written", async () => {
        await expect_output(`a. c.`);
        const rules = ingredient(2).getByRole('textbox').first();
        await click(1, 'skip');
        await rules.fill('z.');
        await page.getByTestId('TopBar-undo').click({ button: 'right' });
        await expect(page.getByTestId('UndoList').getByRole('menuitem').first()).toHaveText('Edited #2. Search Models');
        await page.getByTestId('UndoList').getByRole('menuitem').nth(1).click();
        await expect(rules).not.toHaveValue('z.');
        await expect_output(`a. c.`);
    });

    test("all ingredients are removed at once, and can be back", async () => {
        await choose_in_menu(page, 'Remove all ingredients');
        await expect_ingredients();
        await expect(page.getByTestId('UndoNotice')).toContainText('Removed all ingredients');
        await choose_in_menu(page, 'Undo');
        await expect_ingredients('Select Predicates', 'Search Models');
        await recipe.output(`a. c.`);
    });

    test("typing capital letters does not show all the buttons to remove, holding Shift does", async () => {
        const bin = (index: number) => ingredient(index).getByTestId('IngredientHeader-shift-remove');
        await page.getByTestId('OperationsDetail-search').focus();
        await ingredient(2).getByText('#2. Search Models').hover();
        await page.keyboard.down('Shift');
        await page.keyboard.press('A');
        await expect(bin(2)).toBeVisible();         // under the pointer
        await page.waitForTimeout(600);
        await expect(bin(1)).toBeHidden();
        await page.keyboard.up('Shift');
        await expect(bin(2)).toBeHidden();

        await page.keyboard.down('Shift');
        await expect(bin(1)).toBeVisible();
        await page.keyboard.up('Shift');
        await expect(bin(1)).toBeHidden();
    });

    test("Shift+Tab leaves the menu button, also with the pointer on the title bar", async () => {
        await ingredient(2).getByText('#2. Search Models').hover();
        const menu = ingredient(2).getByTestId('IngredientHeader-menu');
        await page.keyboard.press('Tab');
        await menu.focus();
        await page.keyboard.down('Shift');
        await expect(menu).toBeFocused();
        await page.keyboard.press('Tab');
        await page.keyboard.up('Shift');
        await expect(ingredient(2).getByTestId('IngredientHeader-stop')).toBeFocused();
    });

    test("skip and apply again", async () => {
        await click(1, 'skip');
        await expect_output(`a. b. c.`);
        await click(1, 'skip');
        await recipe.output(`a. c.`);
    });

    test("terminate the recipe", async () => {
        await click(1, 'stop');
        await expect_output(`a.`);
        await expect(ingredient(1).getByText('Not run')).toHaveCount(0);
        await expect(ingredient(2).getByText('Not run')).toBeVisible();
        await page.getByTestId('RecipePanel-stop').getByRole('button', { name: 'Go on' }).click();
        await expect_output(`a. c.`);
        await expect(page.getByTestId('RecipePanel-stop')).toHaveCount(0);
        await click(1, 'stop');
        await recipe.output(`a.`);
    });

    test("without title bar: a small bar on the ingredient, or a row if there is nothing to see", async () => {
        await click(2, 'hide-header');
        await expect(ingredient(2).getByText('#2.')).toHaveCount(0);
        const item = page.locator('#recipe_ingredients > *').nth(1);
        const show = item.getByRole('button', { name: 'Show title bar' });
        await item.hover();
        await expect(item.locator('.floating-bar')).toHaveCSS('opacity', '1');
        await expect(page.getByTestId('RecipePanel-hidden')).toHaveCount(0);
        await show.click();
        await expect_ingredients('Select Predicates', 'Search Models');

        await click(2, 'show');     // no details, then no title bar: nothing to see
        await click(1, 'show');
        await click(1, 'hide-header');
        await expect(page.getByTestId('RecipePanel-hidden')).toHaveText(/1 hidden ingredient:\s*Select Predicates/);
        await click(2, 'hide-header');
        await expect(page.getByTestId('RecipePanel-hidden')).toHaveText(/2 hidden ingredients:\s*Select Predicates, Search Models/);
        await expect(page.getByRole('button', { name: 'Show title bar' })).toHaveCount(0);
        await page.getByTestId('RecipePanel-hidden').click();
        await page.getByRole('button', { name: 'Show title bar' }).nth(1).click();
        await expect(page.getByTestId('RecipePanel-hidden')).toHaveText(/1 hidden ingredient:/);
        await expect_output(`a. c.`);
    });

    test("move down and up", async () => {
        await click(1, 'move-down');
        await expect_ingredients('Search Models', 'Select Predicates');
        await expect_output(`a.`);
        await click(2, 'move-up');
        await expect_ingredients('Select Predicates', 'Search Models');
        await recipe.output(`a. c.`);
    });

    test("the first ingredient can't move up, the last can't move down", async () => {
        await ingredient(1).getByTestId('IngredientHeader-menu').click();
        await expect(page.getByTestId('IngredientHeader-move-up')).toBeDisabled();
        await page.keyboard.press('Escape');
        await ingredient(2).getByTestId('IngredientHeader-menu').click();
        await expect(page.getByTestId('IngredientHeader-move-down')).toBeDisabled();
    });

    test("the help opens on request only, and closes with its button, Escape and a click outside", async () => {
        const help = page.getByTestId('IngredientHelp');
        const button = ingredient(2).getByTestId('IngredientHeader-help');
        await ingredient(2).getByText('#2. Search Models').hover();
        await page.waitForTimeout(600);     // more than the pause of the popovers
        await expect(page.locator('.help-popover')).toHaveCount(0);
        await button.click();
        await expect(help).toContainText('replaces each input model');
        await expect(help).toBeInViewport({ ratio: 1 });
        await button.click();
        await expect(help).toHaveCount(0);
        await button.click();
        await page.keyboard.press('Escape');
        await expect(help).toHaveCount(0);
        await expect(button).toBeFocused();
        await click(1, 'help-entry');
        await expect(help).toContainText('Select Predicates');
        await page.locator('#recipe_panel_column').click({ position: { x: 10, y: 3 } });
        await expect(help).toHaveCount(0);
        await button.click();
        const link = help.getByRole('link', { name: 'Full documentation' });
        const docs = await page.context().newPage();
        await docs.goto(await link.evaluate((a: HTMLAnchorElement) => a.href));
        await expect(docs.getByRole('heading', { name: 'Search Models', exact: true })).toBeVisible({ timeout: 15000 });
        await docs.close();
    });

    test("the title bar has the pointer of what can be dragged, not its buttons; it is dragged by the name, too", async () => {
        const title = ingredient(2).getByText('#2. Search Models');
        await title.hover();
        const cursor = (locator) => locator.evaluate(element => getComputedStyle(element).cursor);
        expect(await cursor(title)).toBe('move');
        expect(await cursor(ingredient(2).getByTestId('IngredientHeader-menu'))).toBe('pointer');
        const [first, second] = [await ingredient(1).boundingBox(), await title.boundingBox()];
        const x = second.x + second.width - 10;
        await page.mouse.move(x, second.y + second.height / 2);
        await page.mouse.down();
        await page.mouse.move(x, second.y - 10, { steps: 5 });
        await page.mouse.move(x, first.y + 10, { steps: 15 });
        await page.waitForTimeout(500);
        await page.mouse.up();
        await expect_ingredients('Search Models', 'Select Predicates');
    });

    test("what an ingredient shows is still there after dragging it, also to the same place", async () => {
        const options = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
        const doc = { id: 'd', operation: 'Documentation', options: { ...options, filter: '^Nop$' } };
        await page.goto('about:blank');
        await page.goto(`/#${compress({ version: 2, input: ['a.'], recipe: [doc, { id: 'n', operation: 'Nop', options }] })}%21`);
        const shown = page.getByTestId('Operation').getByRole('heading', { name: 'Nop', exact: true });
        await expect(shown).toBeVisible({ timeout: 15000 });
        const drag = async (index: number, to_y: (y: number) => Promise<number>) => {
            const box = await ingredient(index).getByText(`#${index}.`).first().boundingBox();
            const [x, y] = [box.x + 5, box.y + box.height / 2];
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x, await to_y(y), { steps: 15 });
            await page.waitForTimeout(500);
            await page.mouse.up();
            await page.waitForTimeout(1500);     // it goes to its place, and the recipe runs
        };
        await drag(1, async y => y + 12);
        await expect(ingredient(1).getByText('#1. Documentation')).toBeVisible();
        await expect(shown).toBeVisible();
        await drag(2, async () => (await ingredient(1).boundingBox()).y + 4);
        await expect(ingredient(2).getByText('#2. Documentation')).toBeVisible();
        await expect(shown).toBeVisible();
    });

    test("duplicate", async () => {
        await click(1, 'duplicate');
        await expect_ingredients('Select Predicates', 'Select Predicates', 'Search Models');
        await recipe.output(`a. c.`);
    });

    // the interceptor is a line, with the number of its position
    async function expect_interceptor(position: number) {
        await expect(page.getByTestId('Interceptor')).toHaveCount(1);
        await expect(page.getByTestId('Interceptor')).toContainText(`#${position}. New ingredients go here`);
        await expect(page.locator('#recipe_ingredients > *').nth(position - 1).getByTestId('Interceptor')).toBeVisible();
    }

    test("one interceptor at most: a new one replaces the previous", async () => {
        await click(2, 'interceptor-above');
        await expect_interceptor(2);
        await click(2, 'interceptor-below');    // the line is not an Operation
        await expect_interceptor(3);
        await page.getByTestId('Interceptor-remove').click();
        await expect(page.getByTestId('Interceptor')).toHaveCount(0);
        await expect_ingredients('Select Predicates', 'Search Models');
    });

    test("new ingredients are added at the interceptor, joined to the operation under the pointer", async () => {
        await click(1, 'interceptor-below');
        await expect_interceptor(2);
        await expect(page.getByTestId('InterceptorWire')).toBeVisible();
        const nop = page.getByTestId('OperationsPanel-list').getByRole('button', { name: 'Nop', exact: true });
        await nop.hover();
        await expect(page.getByTestId('Interceptor')).toContainText('Nop goes here');
        await nop.click();
        await expect(ingredient(2).getByText('#2. Nop')).toBeVisible();
        await expect(ingredient(3).getByText('#4. Search Models')).toBeVisible();
        await expect_output(`a. c.`);
    });

    test("ingredients are moved by dragging their index", async () => {
        const handle = (index: number) => ingredient(index).getByText(`#${index}.`).first();
        const [first, second] = [await handle(1).boundingBox(), await handle(2).boundingBox()];
        const x = second.x + 5;
        await page.mouse.move(x, second.y + second.height / 2);
        await page.mouse.down();
        await page.mouse.move(x, second.y - 10, { steps: 5 });
        await page.mouse.move(x, first.y + first.height / 2, { steps: 15 });
        await page.waitForTimeout(500);     // the other ingredient makes room
        await page.mouse.up();
        await expect_ingredients('Search Models', 'Select Predicates');
        await expect_output('a.');
    });
});
