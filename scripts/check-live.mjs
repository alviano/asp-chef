// Check the live site as visitors see it: the tests run on the code of the repository, not on what is published.
// Usage: node scripts/check-live.mjs [origin]
// What fails is tried again after RETRY_SECONDS (default 180), as the problem may be in the network. The exit status is
// 1 if something still fails; pictures of the failures are in test-results/live.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { chromium } from '@playwright/test';
import { deflate, inflate } from 'pako';

const ORIGIN = (process.argv[2] ?? 'https://asp-chef.alviano.net').replace(/\/$/, '');
const RETRY_SECONDS = Number(process.env.RETRY_SECONDS ?? 180);
const PICTURES = 'test-results/live';
const PAGES_AT_ONCE = 4;
const MINIMUM_SHORT_LINKS = 10;    // fewer: the page of the examples is not the expected one

const base64 = text => Buffer.from(text).toString('base64');

function recipe_link(recipe) {
    return `#${Buffer.from(deflate(base64(JSON.stringify(recipe)))).toString('base64')}%21`;
}

/** The recipe in the address of a page (as JSON text). */
function recipe_of(address) {
    const data = decodeURIComponent(new URL(address).hash).slice(1).replace(/!$/, '').split(';').pop();
    return Buffer.from(Buffer.from(inflate(Buffer.from(data, 'base64'))).toString(), 'base64').toString();
}

const RECIPE = {
    version: 1, input: ['a(1..3).'], encode_input: false, recipe: [{
        id: 'search', operation: 'Search Models', options: {
            stop: false, apply: true, show: true, readonly: false, hide_header: false, height: 200, rules: 'b(X+1) :- a(X).',
            number: 1, raises: true, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false,
        },
    }],
};
const EXPECTED = 'a(1). a(2). a(3). b(2). b(3). b(4).';
const sorted_lines = text => text.trim().split(/\s+/).sort().join(' ');

function expect(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

/** Open an address in a new visitor's browser, and give the page to `check`; errors of the page are failures. */
async function visit(browser, name, address, check) {
    const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    try {
        await context.addInitScript(() => {
            if (window === window.top) {    // not in frames, as the toolbar that Netlify adds to previews
                localStorage.setItem('privacy-policy', 'accepted');
            }
        });
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        try {
            await page.goto(ORIGIN + address);
            await check(page);
            expect(errors.length === 0, `errors in the page: ${errors.join('; ')}`);
        } catch (error) {
            mkdirSync(PICTURES, { recursive: true });
            await page.screenshot({ path: join(PICTURES, `${name.replace(/\W+/g, '-')}.png`) }).catch(() => { /* no picture */ });
            throw error;
        }
    } finally {
        await context.close();
    }
}

async function wait_for_text(locator, accept, what) {
    let text = '';
    for (let attempt = 0; attempt < 60; attempt++) {
        text = (await locator.allTextContents()).join('\n');
        if (accept(text)) {
            return text;
        }
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error(`${what}, found: ${JSON.stringify(text.slice(0, 200))}`);
}

const check_recipe = browser => visit(browser, 'recipe', `/${recipe_link(RECIPE)}`, page =>
    wait_for_text(page.getByTestId('OutputPanel-textarea').locator('.d-test'), text => sorted_lines(text) === EXPECTED,
        `the output is not ${EXPECTED}`));

/** A recipe opens with the app of its version (`expected`), from the address of any of the two apps. */
const check_version = (browser, address, version, expected) => visit(browser, `${address} version ${version}`,
    `${address}${recipe_link({ ...RECIPE, version })}`, async page => {
        await page.waitForURL(({ pathname }) => pathname === expected, { waitUntil: 'commit' });
        await wait_for_text(page.getByTestId('OutputPanel-textarea').locator('.d-test'), text => sorted_lines(text) === EXPECTED,
            `the output is not ${EXPECTED}`);
        expect(new URL(page.url()).pathname === expected, `it does not stay at ${expected}`);
        if (expected === '/v1/') {      // a copy in v2, which stays there
            const popup = page.context().waitForEvent('page');
            await page.getByTestId('RecipePanel-open-in-v2').click();
            const copy = await popup;
            await wait_for_text(copy.getByTestId('OutputPanel-textarea').locator('.d-test'),
                text => sorted_lines(text) === EXPECTED, `the output of the copy in v2 is not ${EXPECTED}`);
            expect(new URL(copy.url()).pathname === '/v2/', `the copy opened at ${new URL(copy.url()).pathname}`);
        }
    });

/** A page with short links, as that with the examples and that with the tutorials; gives its short links. */
async function check_links(browser, address) {
    let links;
    await visit(browser, address, address, async page => {
        await page.getByTestId('Markdown-output').locator('a').first().waitFor();
        await page.waitForTimeout(3000);       // the other ingredients of the page
        const addresses = await page.getByTestId('Markdown-output').locator('a[href]').evaluateAll(all => all.map(a => a.href));
        links = [...new Set(addresses.filter(href => URL.canParse(href)).map(href => new URL(href)).filter(({ pathname }) => /^\/s\/./.test(pathname))
            .map(({ pathname, hash }) => pathname + hash))];
        expect(links.length >= MINIMUM_SHORT_LINKS, `only ${links.length} short links in the page`);
    });
    return links;
}

const check_short_link = (browser, link) => visit(browser, link, link, async page => {
    await page.waitForURL(({ pathname }) => !pathname.startsWith('/s/'), { waitUntil: 'commit' });
    await page.getByTestId('Operation').first().waitFor({ state: 'attached' });
    if (/^\/s\/tutorials\/.*\/(page|solution)$/.test(link)) {     // recipes, maybe with little text or none: they must run
        if (link.endsWith('/page')) {
            await wait_for_text(page.getByTestId('Markdown-output'), text => text.trim() !== '', 'no text of the page');
            // a page does not show the errors that stop the recipe: the same recipe, with the panel of the output
            const address = new URL(page.url()).pathname + recipe_link({ ...JSON.parse(recipe_of(page.url())), show_io_panel: true });
            await page.goto(ORIGIN + address);     // changes only the part after #
            await page.reload();
        }
        await page.waitForTimeout(3000);       // the editor is also ready before the recipe starts
        await wait_for_text(page.getByTestId('AspChef-baking-bar').locator('.d-test'), text => text.trim() === 'Ready!', 'the recipe does not end');
        const errors = await page.locator('.alert-danger', { has: page.locator('.alert-heading') }).allTextContents();
        expect(errors.length === 0, `errors in the recipe: ${errors.join('; ').slice(0, 300)}`);
    } else if (link.startsWith('/s/tutorials/')) {
        await wait_for_text(page.getByTestId('Markdown-output'), text => text.trim().length > 100, 'no text of the tutorial');
    } else {
        await page.waitForTimeout(3000);
    }
    for (const problem of ['Unrecoverable Error', 'Unknown operation']) {
        expect(await page.getByText(problem).count() === 0, `the page reports: ${problem}`);
    }
    // the videos of a tutorial: their addresses are in the recipe
    const videos = new Set(recipe_of(page.url()).match(/https:\/\/[^\s"()\\]+\.mp4/g));
    for (const video of videos) {
        const { status, headers } = await fetch(video, { method: 'HEAD' });
        expect(status === 200 && headers.get('content-type') === 'video/mp4', `${video}: ${status} ${headers.get('content-type')}`);
    }
});

/** The command published on npm. */
async function check_command() {
    const folder = mkdtempSync(join(tmpdir(), 'asp-chef-live-'));     // not here, where the command is not a dependency
    try {
        const output = execFileSync('npx', ['--yes', 'asp-chef@latest', `https://asp-chef.alviano.net/${recipe_link(RECIPE)}`],
            { cwd: folder, encoding: 'utf8', timeout: 120000 });
        expect(sorted_lines(output) === EXPECTED, `the output is not ${EXPECTED}, found: ${output}`);
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
}

/** Run the checks (name → function), a few at once; gives those that failed. */
async function run(checks) {
    const failed = new Map();
    const queue = [...checks];
    await Promise.all(Array.from({ length: PAGES_AT_ONCE }, async () => {
        while (queue.length > 0) {
            const [name, check] = queue.shift();
            try {
                await check();
                console.log(`ok: ${name}`);
            } catch (error) {
                error.message = stripVTControlCharacters(error.message).trim();
                console.log(`FAILED: ${name}: ${error.message}`);
                failed.set(name, { check, error });
            }
        }
    }));
    return failed;
}

rmSync(PICTURES, { recursive: true, force: true });
const browser = await chromium.launch();
try {
    const all_links = new Set();
    const add_links = async address => {
        for (const link of await check_links(browser, address)) {
            all_links.add(link);
        }
    };
    const links_to_check = () => [...all_links].map(link => [link, () => check_short_link(browser, link)]);
    const failed = await run([
        ['a recipe', () => check_recipe(browser)],
        ...[['/v1/', 1, '/v1/'], ['/v1/', 2, '/v2/'], ['/v2/', 1, '/v1/'], ['/v2/', 2, '/v2/']].map(([address, version, expected]) =>
            [`version ${version} at ${address}`, () => check_version(browser, address, version, expected)]),
        ['the examples', () => add_links('/s')],
        ['the tutorials', () => add_links('/s/tutorials')],
        ['npx asp-chef', check_command],
    ]);
    const failed_links = await run(links_to_check());

    let remaining = new Map([...failed, ...failed_links]);
    if (remaining.size > 0) {
        console.log(`\nTrying again in ${RETRY_SECONDS} seconds: ${[...remaining.keys()].join(', ')}`);
        await new Promise(resolve => setTimeout(resolve, RETRY_SECONDS * 1000));
        rmSync(PICTURES, { recursive: true, force: true });
        const known = new Set(all_links);
        remaining = await run([...remaining].map(([name, { check }]) => [name, check]));
        // the page of the examples, or that of the tutorials, opened only now
        remaining = new Map([...remaining, ...await run(links_to_check().filter(([link]) => !known.has(link)))]);
    }
    for (const [name, { error }] of remaining) {
        console.log(`::error title=${name}::${error.message.replaceAll('\n', ' ')}`);
    }
    console.log(remaining.size === 0 ? '\nThe live site works.' : `\n${remaining.size} problems.`);
    process.exitCode = remaining.size === 0 ? 0 : 1;
} finally {
    await browser.close();
}
