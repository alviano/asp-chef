// Check the npm package of the command line: packed, installed in an empty folder as users do, and run on a recipe.
// Usage: npm run build:cli && node scripts/check-cli.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { deflate } from 'pako';

const folder = mkdtempSync(join(tmpdir(), 'asp-chef-cli-'));
const npm = (...args) => execFileSync('npm', args, { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const base64 = text => Buffer.from(text).toString('base64');

/** A link as those of the app. */
function link(input, recipe) {
    const json = JSON.stringify({ version: 1, input: [input], encode_input: false, recipe });
    return `https://asp-chef.alviano.net/#${Buffer.from(deflate(base64(json))).toString('base64')}!`;
}

try {
    const [{ filename }] = JSON.parse(npm('pack', resolve('build-cli'), '--json'));
    writeFileSync(join(folder, 'package.json'), '{"private": true}');
    npm('install', '--no-audit', '--no-fund', `./${filename}`);
    const run = (...args) => execFileSync(join(folder, 'node_modules', '.bin', 'asp-chef'), args, { cwd: folder, encoding: 'utf8' }).trim();
    const equal = (what, actual, expected) => {
        if (actual !== expected) {
            throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        }
        console.log(`ok: ${what}`);
    };
    const common = { stop: false, apply: true, show: true, readonly: false, hide_header: false };

    equal('--version', run('--version'), JSON.parse(readFileSync('package.json', 'utf8')).version);
    for (const options of [[], ['--more-memory']]) equal(`clingo ${options}`, run(...options, link('a.', [
        { operation: 'Search Models', options: { ...common, rules: '{b} :- a.', number: 0, raises: false, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false } },
    ])).split('\n').sort().join(' '), 'a. a. b. §');
    // a bundled library (xlsx), loaded on use
    equal('CSV', run(link(`__base64__("${base64('x,1\ny,2')}").`, [
        { operation: 'Parse CSV', options: { ...common, decode_predicate: '__base64__', output_predicate: '__cell__', separator: ',', echo_encoded_content: false } },
    ])).split('\n').sort().join(' '), '__cell__(1,1,"x"). __cell__(1,2,1). __cell__(2,1,"y"). __cell__(2,2,2).');
    equal('MiniZinc', run(link('__input__(n, value). __input__(n, 3).', [
        { operation: 'MiniZinc', options: { ...common, model: 'int: n; var 1..n: x; constraint x > 2; solve satisfy;', number: 0, raises: true, decode_predicate: '__base64__', input_predicate: '__input__', output_predicate: '__output__', echo: false } },
    ])), '__output__("x",value).\n__output__("x",3).');
    // a library of the package's dependencies, loaded on use
    equal('Python', run(link('p(1). p(2).', [
        { operation: '@preview/Python', options: { ...common, height: 200, code: 'return [[{"str": f"n({len(m)})"}] for m in input]', options: {} } },
    ]), '--allow-python'), 'n(2).');
    equal('SWI Prolog', run(link(`__program__("${base64('p(1). p(2).')}"). __query__("${base64('p(X), X > 1')}").`, [
        { operation: '@preview/SWI Prolog', options: { ...common, program_predicate: '__program__', query_predicate: '__query__', output_predicate: '__answer__', multistage: false } },
    ])).split('\n').at(-1), '__answer__(2).');
    // the server for AI assistants: the tools work over the standard input and output, also without a page
    const client = new Client({ name: 'check', version: '0' });
    await client.connect(new StdioClientTransport({
        command: join(folder, 'node_modules', '.bin', 'asp-chef'), args: ['mcp', '--port', '0'], cwd: folder,
        env: { ...process.env, ASP_CHEF_API_KEYS: 'not JSON: the recipes do not get it' },
    }));
    const call = async (name, args) => (await client.callTool({ name, arguments: args })).content[0].text;
    equal('mcp: a recipe', await call('run_recipe', { input: 'a.', recipe: [{ operation: 'Search Models', options: { rules: 'b :- a.' } }] }), '1 model:\na.\nb.');
    equal('mcp: documentation', (await call('get_operation_docs', { operation: 'Parse CSV' })).includes('separator (default "TAB")'), true);
    equal('mcp: no page', (await call('get_recipe', {})).startsWith('No page of ASP Chef is connected'), true);
    await client.close();
} finally {
    rmSync(folder, { recursive: true, force: true });
}
