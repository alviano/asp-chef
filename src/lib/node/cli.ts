/*
 * Run a recipe of ASP Chef from the command line (npm package `asp-chef`). Build with `npm run build:cli`, then:
 *
 *   node build-cli/asp-chef.js <recipe link> [--input <file>|-] [--json]
 */
import { fork } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { decode_recipe_url, type RecipeData } from '$lib/core/recipe_format';
import { format_decoded_models, format_models } from '$lib/core/pipeline';
import { supports_64_bits } from '$lib/core/clingo6';
import { default_wasm_path, load_operations, node_clingo_run, run_recipe_in_node } from '$lib/node/runner';

declare const __CLI_VERSION__: string;     // vite.cli.config.ts

const USAGE = `Usage: asp-chef <recipe link> [options]
       asp-chef mcp [--port <port>] [--allow-origin <origin>]

Run a recipe of ASP Chef (a link copied from the app, also a short link) and print its output.

asp-chef mcp is a server for AI assistants (Model Context Protocol): they work on the recipe of the page where the
ingredient "@LLMs/MCP AI Assistant" is connected. It is started by the assistant (see the README):
  --port <port>          the port for the page (default: 8100, as in the ingredient)
  --allow-origin <origin> accept also the pages of another site, e.g. https://example.org

Options:
  -i, --input <file>     the input of the recipe (replaces the one in the link); - for the standard input
  -e, --encode-input     the input is text, encoded in Base64 (as the "Encode input" button of the app)
  -j, --json             print the output as JSON: an array of models, each an array of atoms
  -s, --server-url <url> the server of ASP Chef, for @dumbo and @opa operations (default: http://localhost:8000)
  -t, --timeout <secs>   timeout of each run of clingo (default: 5, as in the app; Set Timeout ingredients change it)
  -m, --more-memory      let clingo use up to 16 GB of memory instead of 4 (a bit slower; it needs Node 24 or later)
  --allow-javascript     run the code of JavaScript operations: it runs with your rights (files, network...),
                         not confined as in the browser; allow it only for recipes you trust
  --allow-python         the same for the code of Python operations; the libraries it imports are downloaded,
                         and kept in ~/.cache/asp-chef
  -v, --verbose          report the operations that cannot run in Node, and the warnings of clingo
  -h, --help             print this help
  --version              print the version

Environment:
  GITHUB_API_TOKEN       token for the GitHub API (short links, files on GitHub)
  ASP_CHEF_API_KEYS      API keys for servers (e.g., LLMs), as JSON: {"<server URL>": "<key>"}

Exit status: 0 if the recipe ran without errors, 2 if some ingredient reported errors (the output is printed),
1 if the recipe could not run.`;

// the standard output is for the output of the recipe: what libraries and JavaScript ingredients log goes elsewhere
const print = (text: string) => { process.stdout.write(`${text}\n`); };
console.log = console.info = console.debug = console.error;

async function read_input(file: string): Promise<string> {
    if (file !== '-') {
        return readFile(file, 'utf8');
    }
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
        chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks).toString('utf8');
}

const RUN_ONE = 'mcp-run-one';     // not for users: a process of `asp-chef mcp`, for one recipe
const MCP_RUN_MS = 60000;

/** Run the recipe that the server sends (see `run_apart`), and send back its report. */
async function run_one(): Promise<number> {
    const data = await new Promise<RecipeData>(resolve => process.once('message', message => resolve(message as RecipeData)));
    const [{ operations }, clingo_run] = await Promise.all([load_operations(), node_clingo_run()]);
    const report = await run_recipe_in_node(data, { clingo_run, operations, no_network: true });
    await new Promise(done => process.send!({ ...report, output: report.output.map(model => model.map(({ str }) => ({ str }))) }, done));
    process.disconnect();
    return 0;
}

/**
 * Run a recipe in another process, stopped after a minute: the recipe is written by a language model, and a program of
 * Prolog that does not end would stop the server. The process does not get the keys of the environment.
 */
function run_apart(data: RecipeData): Promise<any> {
    const { GITHUB_API_TOKEN: _token, ASP_CHEF_API_KEYS: _keys, ...env } = process.env;
    return new Promise((resolve, reject) => {
        const child = fork(fileURLToPath(import.meta.url), [RUN_ONE], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
        let log = '';
        child.stderr!.on('data', data => { log = (log + data).slice(-2000); });
        const timer = setTimeout(() => {
            child.kill('SIGKILL');
            reject(new Error(`The recipe was stopped: it did not end in ${MCP_RUN_MS / 1000} seconds`));
        }, MCP_RUN_MS);
        child.once('message', resolve);
        child.once('error', reject);
        child.once('close', () => { clearTimeout(timer); reject(new Error(`The recipe could not run. ${log}`)); });    // nothing, if there is a message
        child.send(data, error => { if (error) reject(error); });
    });
}

async function mcp(args: string[]): Promise<number> {
    const { values } = parseArgs({ args, options: { port: { type: 'string' }, 'allow-origin': { type: 'string', multiple: true } } });
    const port = Number(values.port ?? 8100);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
        console.error(`Invalid port: ${values.port}`);
        return 1;
    }
    const [{ serveStdio }, { create_mcp_server, documentation_file }, { Bridge }, { operations }] = await Promise.all([
        import('@modelcontextprotocol/server/stdio'), import('$lib/node/mcp'), import('$lib/node/mcp_bridge'), load_operations(),
    ]);
    const bridge = new Bridge({ port, allowed_origins: values['allow-origin'] });
    // the page can connect before the first command; if the port is taken the assistant is told when it needs the page
    await bridge.listen().catch(error => console.error(error.message));
    const documentation = (operation: string) =>
        readFile(new URL(`./doc/${documentation_file(operation)}`, import.meta.url), 'utf8').catch(() => undefined);
    serveStdio(() => create_mcp_server({ version: __CLI_VERSION__, bridge, operations, documentation, run: run_apart }),
        { onerror: error => console.error(error.message) });
    // the assistant that started the server is gone
    await new Promise(done => { process.stdin.once('end', done).once('close', done); process.once('SIGTERM', done).once('SIGINT', done); });
    bridge.close();
    process.exit(0);
}

async function main(): Promise<number> {
    if (process.argv[2] === 'mcp') {
        return mcp(process.argv.slice(3));
    }
    if (process.argv[2] === RUN_ONE && process.send) {
        return run_one();
    }
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            input: { type: 'string', short: 'i' },
            'encode-input': { type: 'boolean', short: 'e' },
            json: { type: 'boolean', short: 'j' },
            'server-url': { type: 'string', short: 's' },
            timeout: { type: 'string', short: 't' },
            'more-memory': { type: 'boolean', short: 'm' },
            'allow-javascript': { type: 'boolean' },
            'allow-python': { type: 'boolean' },
            verbose: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' },
            version: { type: 'boolean' },
        },
    });
    if (values.version) {
        print(__CLI_VERSION__);
        return 0;
    }
    if (values.help || positionals.length !== 1) {
        (values.help ? print : console.error)(USAGE);
        return values.help ? 0 : 1;
    }

    const clingo_timeout = values.timeout === undefined ? undefined : Number(values.timeout);
    if (clingo_timeout !== undefined && !(clingo_timeout > 0)) {
        console.error(`Invalid timeout: ${values.timeout} (a number of seconds, greater than 0)`);
        return 1;
    }

    if (values['more-memory'] && !supports_64_bits()) {
        console.error('--more-memory needs Node 24 or later');
        return 1;
    }

    const github_api_token = process.env.GITHUB_API_TOKEN || null;
    const [data, loaded, clingo_run] = await Promise.all([
        decode_recipe_url(positionals[0], { fetch, github_api_token }),
        load_operations(),
        node_clingo_run(default_wasm_path(values['more-memory'] ? 'clingo64' : 'clingo')),
    ]);
    if (values.verbose) {
        for (const [operation, reason] of loaded.unavailable) {
            console.error(`Operation not available in Node: ${operation} (${reason})`);
        }
    }
    if (values.input !== undefined) {
        data.input = await read_input(values.input);
        data.encode_input = values['encode-input'] ?? false;
    }

    const report = await run_recipe_in_node(data, {
        clingo_run,
        operations: loaded.operations,
        github_api_token,
        server_url: values['server-url'],
        clingo_timeout,
        allow_javascript: values['allow-javascript'] ?? false,
        allow_python: values['allow-python'] ?? false,
        api_keys: JSON.parse(process.env.ASP_CHEF_API_KEYS || '{}'),
    });
    for (const notification of report.notifications) {
        console.error(notification);
    }
    for (const warning of values.verbose ? report.warnings : []) {
        console.error(warning);
    }
    for (const error of report.errors) {
        console.error(error);
    }
    if (values.json) {
        print(JSON.stringify(report.output.map(model => model.map(atom => atom.str))));
    } else {
        print(data.decode_output ? format_decoded_models(report.output) : format_models(report.output));
    }
    return report.errors.length > 0 ? 2 : 0;
}

main().then(
    (status) => { process.exitCode = status; },
    (error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    },
);
