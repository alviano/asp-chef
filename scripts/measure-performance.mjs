// Startup and processing times of ASP Chef, on a production build:
//
//   npm run build && node scripts/serve-build.mjs &                (build/ served as Netlify does)
//   node scripts/measure-performance.mjs            (BASE=http://localhost:5199, RUNS=5)
//
// The recipes are the Fortress and Aquarium links of tests/test.README.ts.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:5199';
const RUNS = Number(process.env.RUNS || 5);
const readme = readFileSync(new URL('../tests/test.README.ts', import.meta.url), 'utf8');
const link = (name) => readme.match(new RegExp(`recipe link for ${name}[^]*?goto\\('(/#[^']+)'`))[1];
const links = { fortress: link('Fortress'), aquarium: link('Aquarium') };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const browser = await chromium.launch();
async function fresh_page() {
    const context = await browser.newContext();
    const page = await context.newPage();
    const stats = { js_requests: 0, js_bytes: 0, other_hosts: new Set() };
    page.on('response', async (response) => {
        const url = new URL(response.url());
        if (!url.href.startsWith(BASE)) stats.other_hosts.add(url.host);
        if (url.pathname.endsWith('.js') || url.pathname.endsWith('.mjs')) {
            stats.js_requests++;
            try { stats.js_bytes += (await response.body()).length; } catch { /* redirects */ }
        }
    });
    return { context, page, stats };
}

const results = { startup_ms: [], startup_js_requests: [], startup_js_kb: [], headless_fortress_ms: [], headless_aquarium_ms: [], app_fortress_ms: [] };
for (let run = 0; run < RUNS; run++) {
    // app startup (privacy policy dialog shown on first visit: the operations are loaded behind it)
    {
        const { context, page, stats } = await fresh_page();
        const t0 = Date.now();
        await page.goto(BASE + '/');
        await page.getByTestId('OperationsPanel-list').getByRole('button').first().waitFor({ timeout: 60000 });
        results.startup_ms.push(Date.now() - t0);
        await page.waitForLoadState('networkidle');
        results.startup_js_requests.push(stats.js_requests);
        results.startup_js_kb.push(Math.round(stats.js_bytes / 1024));
        if (run === 0 && stats.other_hosts.size) console.log('other hosts at startup:', [...stats.other_hosts].join(', '));
        // a large recipe in the app, until "Ready!"
        await page.getByRole('button').filter({ hasText: 'Accept and close' }).click();
        const t1 = Date.now();
        await page.goto(BASE + links.fortress);
        await page.reload();
        await page.getByTestId('AspChef-baking-bar').locator('.d-test').filter({ hasText: 'Ready!' }).waitFor({ state: 'attached', timeout: 60000 });
        results.app_fortress_ms.push(Date.now() - t1);
        await context.close();
    }
    for (const name of ['fortress', 'aquarium']) {
        const { context, page } = await fresh_page();
        const t0 = Date.now();
        await page.goto(BASE + '/headless#' + links[name].slice(2));
        await page.getByTestId('Headless-output').filter({ hasText: /\S/ }).waitFor({ timeout: 60000 });
        results[`headless_${name}_ms`].push(Date.now() - t0);
        await context.close();
    }
}
await browser.close();
for (const [key, values] of Object.entries(results)) console.log(key.padEnd(24), 'median', String(median(values)).padStart(6), '  runs', values.join(' '));
