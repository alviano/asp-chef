import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';
import { readFileSync } from 'node:fs';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const AZURE = 'https://myadt.api.weu.digitaltwins.azure.net';

// the app with Azure credentials, and a recipe reading the twins of `endpoint`: the Authorization of its requests
async function open(page, endpoint: string, twin: Record<string, unknown> = { temp: 21.5 }) {
    const requests: string[] = [];
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    await page.route('https://login.microsoftonline.com/**', route => {
        requests.push('login');
        return route.fulfill({ json: { access_token: 'TOKEN', expires_in: 3600 }, headers: cors });
    });
    await page.route(`${endpoint}/**`, route => {
        if (route.request().method() !== 'OPTIONS') {
            requests.push(route.request().headers()['authorization']);
        }
        return route.fulfill({ json: { value: [{ $dtId: 'my-twin', $metadata: { $model: 'dtmi:ex:A;1' }, ...twin }] }, headers: cors });
    });
    await page.addInitScript(() => sessionStorage.setItem('@DTDL/Azure credentials',
        JSON.stringify({ tenant_id: 'tenant', client_id: 'client', client_secret: 'secret' })));
    const recipe = [
        { id: 'config', operation: '@DTDL/Config', options: { ...COMMON_OPTIONS, endpoint, api_version: '2023-10-31', model_filter: '', predicate: '__dtdl_azure_config__' } },
        { id: 'instances', operation: '@DTDL/Instances', options: { ...COMMON_OPTIONS, predicate_config: '__dtdl_azure_config__',
            predicate_dtdl: '__base64__', predicate_output: 'dtdl_', label_predicates: '', rules: '' } },
    ];
    await page.goto(`/#${compress({ version: 1, input: ['a.'], recipe })}%21`);
    // before the recipe is processed the panel has no endpoint (and sends nothing)
    await expect(async () => {
        await page.getByRole('button', { name: 'Refresh' }).click();
        await expect(page.getByText('Endpoint not configured')).toBeHidden({ timeout: 500 });
    }).toPass({ timeout: 20000 });
    return requests;
}

test.describe('@DTDL/Instances', () => {
    test('reads the twins of Azure', async ({ page }) => {
        const requests = await open(page, AZURE);
        await expect(page.getByText('my-twin').first()).toBeAttached({ timeout: 15000 });
        expect(requests).toEqual(['login', 'Bearer TOKEN']);
    });

    test('compares decimals in rules with @expr, and warns about rules without it', async ({ page }) => {
        await open(page, AZURE);
        await page.getByText('Rules', { exact: true }).click();
        const rules = page.getByPlaceholder('Write ASP rules here');
        const warning = page.getByText('Some values are decimals');
        await rules.fill('alert(T) :- dtdl_property_value(T, "temp", V), V > 25.');
        await expect(warning).toBeVisible();
        await rules.fill('warm(T) :- dtdl_property_value(T, "temp", V), @expr(V, " > 21") = true. hot(T) :- dtdl_property_value(T, "temp", V), @expr(V, " > 25") = true.');
        await expect(warning).toBeHidden();
        await page.getByRole('button', { name: 'Run Rules' }).click();
        await expect(page.getByText('1 derived fact', { exact: false })).toBeVisible({ timeout: 15000 });
        await expect(page.getByText('warm("my-twin")').first()).toBeAttached();

        // the derived facts are a model of the output, and the rules are in the recipe
        await expect(page.getByTestId('OutputPanel-textarea')).toContainText('warm("my-twin").', { timeout: 15000 });
        await expect(page.getByText('my-twin').first()).toBeAttached();     // the twins are still there
        await page.waitForTimeout(300);     // the URL is updated after a short delay
        await page.reload();
        await expect(async () => {      // the tabs are shown with the twins
            await page.getByRole('button', { name: 'Refresh' }).click();
            await page.getByText('Rules', { exact: true }).click({ timeout: 1500 });
        }).toPass({ timeout: 20000 });
        await expect(rules).toHaveValue(/^warm\(T\)/);
    });

    test('refreshes the values to edit, except those changed by the user', async ({ page }) => {
        const twin = { temp: 21, speed: 1, name: 'old' };
        await open(page, AZURE, twin);
        const patches: unknown[] = [];
        await page.route(`${AZURE}/digitaltwins/**`, route => {
            if (route.request().method() === 'PATCH') {
                patches.push(route.request().postDataJSON());
            }
            return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        });
        await page.getByText('Edit', { exact: true }).click();
        const field = (name: string) => page.locator('.input-group').filter({ has: page.getByText(name, { exact: true }) }).locator('input');
        await expect(field('temp')).toHaveValue('21');
        await field('name').fill('mine');

        Object.assign(twin, { temp: 30, speed: 2 });    // changed on Azure
        await page.getByRole('button', { name: 'Refresh' }).click();
        await expect(field('temp')).toHaveValue('30');
        await expect(field('speed')).toHaveValue('2');
        await expect(field('name')).toHaveValue('mine');

        await page.getByRole('button', { name: 'Push to Azure' }).click();
        await page.getByRole('button', { name: 'Conferma push' }).click();
        await expect(page.getByText('Push completed successfully')).toBeVisible();
        expect(patches).toEqual([[{ op: 'replace', path: '/name', value: 'mine' }]]);

        Object.assign(twin, { name: 'newer' });         // what was pushed is no longer a change of the user
        await page.getByRole('button', { name: 'Refresh' }).click();
        await expect(field('name')).toHaveValue('newer');
    });

    test('exports the twins as CSV and JSON', async ({ page }) => {
        await open(page, AZURE, { temp: 21.5, name: 'the "best"' });
        await expect(page.getByText('my-twin').first()).toBeAttached({ timeout: 15000 });
        const exported = async (name: string) => {
            await page.getByRole('button', { name: 'Export' }).click();
            const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
            return readFileSync(await download.path(), 'utf8');
        };
        expect(await exported('CSV (tutti)')).toBe('"$dtId","$model","temp","name"\n"my-twin","dtmi:ex:A;1",21.5,"the ""best"""');
        expect(JSON.parse(await exported('JSON (tutti)'))).toEqual([{ $dtId: 'my-twin', $model: 'dtmi:ex:A;1', temp: 21.5, name: 'the "best"' }]);
    });

    test('does not send the token of Azure to the site of a recipe', async ({ page }) => {
        const requests = await open(page, 'https://evil.example');
        await expect(page.getByText('your Azure token was not sent')).toBeVisible({ timeout: 15000 });
        expect(requests).toEqual([]);
    });
});
