/*
 * Run a recipe of ASP Chef from the command line (npm package `asp-chef`). Build with `npm run build:cli`, then:
 *
 *   node build-cli/asp-chef.js <recipe link> [--input <file>|-] [--json]
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { decode_recipe_url } from '$lib/core/recipe_format';
import { format_decoded_models, format_models } from '$lib/core/pipeline';
import { supports_64_bits } from '$lib/core/clingo6';
import { default_wasm_path, load_operations, node_clingo_run, run_recipe_in_node } from '$lib/node/runner';

declare const __CLI_VERSION__: string;     // vite.cli.config.ts

const USAGE = `Usage: asp-chef <recipe link> [options]

Run a recipe of ASP Chef (a link copied from the app, also a short link) and print its output.

Options:
  -i, --input <file>     the input of the recipe (replaces the one in the link); - for the standard input
  -e, --encode-input     the input is text, encoded in Base64 (as the "Encode input" button of the app)
  -j, --json             print the output as JSON: an array of models, each an array of atoms
  -s, --server-url <url> the server of ASP Chef, for @dumbo and @opa operations (default: http://localhost:8000)
  -t, --timeout <secs>   timeout of each run of clingo (default: 5, as in the app; Set Timeout ingredients change it)
  -m, --more-memory      let clingo use up to 16 GB of memory instead of 4 (a bit slower; it needs Node 24 or later)
  --allow-javascript     run the code of JavaScript operations: it runs with your rights (files, network...),
                         not confined as in the browser; allow it only for recipes you trust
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

async function main(): Promise<number> {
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
