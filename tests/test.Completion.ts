import {expect, test} from '@playwright/test';
import {compress} from 'dumbo-svelte/compress';

/*
 * Suggestions in the editors: from the recipe and the program, in ASP; of the language, in JavaScript.
 */

const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 100 };
const search = (id: string, rules: string, options = {}) => ({ id, operation: 'Search Models', options: { ...common, rules, number: 1, raises: true,
    input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false, ...options } });

test.describe("Suggestions", () => {
    test.describe.configure({ mode: 'parallel' });

    async function open(page, recipe, output: string) {
        await page.addInitScript(() => {
            localStorage.setItem('privacy-policy', 'accepted');
            localStorage.setItem('news', '2');
        });
        await page.goto(`/#${compress({ version: 2, input: ['edge(a,b). edge(b,c).'], recipe })}%21`);
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toContainText(output, { timeout: 20000 });
    }

    const editor = (page, index: number) => page.getByTestId('Operation').nth(index - 1).locator('.cm-content');
    const popup = (page) => page.locator('.cm-tooltip-autocomplete');

    // CodeMirror ignores the keys of a list that has just been shown (interactionDelay)
    async function shown(page, text: string | RegExp) {
        await expect(popup(page).getByRole('option', { name: text }).first()).toBeVisible();
        await page.waitForTimeout(150);
    }

    test("a predicate of the previous ingredient, with its arguments to fill", async ({ page }) => {
        await open(page, [search('1', 'reach(X,Y,1) :- edge(X,Y).'), search('2', '')], 'reach(a,b,1)');
        await editor(page, 2).click();
        await page.keyboard.type('two(X) :- rea');
        await shown(page, 'reach/3');
        await expect(page.locator('.cm-completionInfo')).toHaveText('e.g. reach(a,b,1)');
        // not cut by the border of the editor, which is small
        await expect(popup(page)).toBeInViewport({ ratio: 1 });
        const box = await popup(page).boundingBox();
        expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.cm-tooltip'), [box.x + 20, box.y + box.height - 5])).toBe(true);
        await page.screenshot({ path: 'test-results/completion-asp.png' });
        await page.keyboard.press('Enter');
        await page.keyboard.type('X');
        await page.keyboard.press('Tab');
        await page.keyboard.type('b');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.type('.');
        await expect(editor(page, 2)).toHaveText('two(X) :- reach(X,b,_).');
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toContainText('two(a)', { timeout: 20000 });
    });

    test("Enter after a complete rule gives a new line, and Escape only closes the list", async ({ page }) => {
        await open(page, [search('1', '')], 'edge(a,b)');
        await editor(page, 1).click();
        await page.keyboard.type('ok :- edge(X,Y).');
        await page.keyboard.press('Enter');
        await page.keyboard.type('ed');
        await shown(page, 'edge/2');
        await page.keyboard.press('Escape');
        await expect(popup(page)).toHaveCount(0);
        await expect(editor(page, 1)).toBeFocused();
        await expect(editor(page, 1).locator('.cm-line')).toHaveText(['ok :- edge(X,Y).', 'ed']);
        await page.keyboard.press('Control+Space');
        await shown(page, 'edge/2');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(editor(page, 1)).not.toBeFocused();
    });

    test("the list stays open while the recipe is saved and baked", async ({ page }) => {
        await open(page, [search('1', '')], 'edge(a,b)');
        await editor(page, 1).click();
        await page.keyboard.type('ok. ed');
        await shown(page, 'edge/2');
        await page.waitForTimeout(2500);
        await expect(popup(page)).toBeVisible();
    });

    test("directives and @-functions", async ({ page }) => {
        const lua = { id: '1', operation: 'Lua @-terms', options: { ...common, content: 'function double(x)\n  return x\nend', encode_predicate: '__base64__' } };
        await open(page, [lua, search('2', '')], 'edge(a,b)');
        await editor(page, 2).click();
        await page.keyboard.type('#sho');
        await shown(page, '#show');
        await page.keyboard.press('Enter');
        await page.keyboard.type(' p(@');
        await shown(page, '@double');
        await page.keyboard.press('Enter');
        await expect(editor(page, 2)).toHaveText('#show p(@double)');
    });

    test("templates: their names, the predicates to connect, and those that they define", async ({ page }) => {
        await open(page, [search('1', '')], 'edge(a,b)');
        await editor(page, 1).click();
        await page.keyboard.type('__ap');
        await shown(page, '__apply_template__');
        await page.keyboard.press('Enter');
        // the names are shown at once
        await shown(page, '@dumbo/');
        await page.keyboard.type('transitive closure');
        await shown(page, /^@dumbo\/transitive closure$/);
        await expect(page.locator('.cm-completionInfo')).toContainText('relation/2, closure/2');
        await page.screenshot({ path: 'test-results/completion-template.png' });
        await page.keyboard.press('Enter');
        await expect(editor(page, 1)).toHaveText('__apply_template__("@dumbo/transitive closure", (relation, relation), (closure, closure)).');
        await page.keyboard.type('ed');
        await shown(page, 'edge/2');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Tab');
        await page.keyboard.type('reach');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        await expect(editor(page, 1).locator('.cm-line')).toHaveText(['__apply_template__("@dumbo/transitive closure", (relation, edge), (closure, reach)).', '']);
        await page.keyboard.type('far(X) :- rea');
        await shown(page, 'reach/2');
        await page.keyboard.press('Enter');
        await page.keyboard.type('a');
        await page.keyboard.press('Tab');
        await page.keyboard.type('X');
        await page.keyboard.press('Tab');
        await page.keyboard.type('.');
        await expect(page.getByTestId('OutputPanel').locator('.atoms')).toContainText('far(c)', { timeout: 20000 });
    });

    test("a template of the program, and the constraints of theories", async ({ page }) => {
        await open(page, [search('1', '')], 'edge(a,b)');
        await editor(page, 1).click();
        await page.keyboard.type('__te');
        await shown(page, '__template__');
        await page.keyboard.press('Enter');
        await page.keyboard.type('mine');
        await page.keyboard.press('Tab');
        await page.keyboard.type('q(X) :- p(X).');
        await expect(editor(page, 1).locator('.cm-line')).toHaveText(['__template__("mine").', 'q(X) :- p(X).', '__end__.']);
        await page.keyboard.press('Control+End');
        await page.keyboard.press('Enter');
        await page.keyboard.type('&su');
        await shown(page, '&sum');
        await page.keyboard.press('Enter');
        await expect(editor(page, 1).locator('.cm-line').last()).toHaveText('&sum{ x; y } <= 0');
    });

    test("JavaScript has colors and its suggestions", async ({ page }) => {
        const code = 'const models = input;\nreturn models;';
        await open(page, [{ id: '1', operation: 'Javascript', options: { ...common, height: 200, code, options: {} } }], 'edge(a,b)');
        const color = (text: string) => editor(page, 1).locator('span', { hasText: new RegExp(`^${text}$`) }).first().evaluate(span => getComputedStyle(span).color);
        expect(await color('const')).not.toBe(await editor(page, 1).evaluate(content => getComputedStyle(content).color));
        await editor(page, 1).locator('.cm-line').first().click();
        await page.keyboard.press('End');
        await page.keyboard.type(' mod');
        await shown(page, 'models');
        await page.screenshot({ path: 'test-results/completion-js.png' });
    });
});
