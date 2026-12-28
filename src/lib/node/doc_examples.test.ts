// @vitest-environment node
// The examples of the documentation give what they say, and the documentation names operations, options and examples that exist.
import { beforeAll, describe, expect, it } from 'vitest';
import { globSync, readFileSync } from 'node:fs';
import { encode_example, type DocExample } from '$lib/core/doc_examples';
import { get_defaults } from '$lib/core/operation';
import { decode_recipe_hash } from '$lib/core/recipe_format';
import { format_models } from '$lib/core/pipeline';
import { type LoadedOperations, load_operations, node_clingo_run, type NodeClingoRun, run_recipe_in_node } from '$lib/node/runner';

const FOLDER = 'static/doc/';
const EXAMPLES = globSync('**/*.json', { cwd: `${FOLDER}examples` }).map(file => file.replaceAll('\\', '/').slice(0, -'.json'.length)).sort();
const read = (name: string) => JSON.parse(readFileSync(`${FOLDER}examples/${name}.json`, 'utf8')) as DocExample;
const LINK = /\]\(\/example\/([^)#]+)\)/g;
const docs = new Map(globSync('**/*.md', { cwd: FOLDER }).map(file => [file.replaceAll('\\', '/'), readFileSync(`${FOLDER}${file}`, 'utf8')]));
const linked = new Set([...docs.values()].flatMap(text => [...text.matchAll(LINK)].map(match => decodeURIComponent(match[1]))));

let loaded: LoadedOperations;
let clingo_run: NodeClingoRun;

beforeAll(async () => {
    [loaded, clingo_run] = await Promise.all([load_operations(), node_clingo_run()]);
}, 60000);

describe('examples of the documentation', () => {
    it('are all linked, and all links have their example', () => {
        expect([...linked].sort()).toEqual(EXAMPLES);
    });

    it.each(EXAMPLES)('%s', async (name) => {
        const example = read(name);
        for (const { operation, options } of example.recipe) {
            const logic = loaded.operations.get(operation);
            if (!logic) {   // without a logic module, or it needs a browser
                expect(example.output, `${operation} does not run here`).toBeNull();
                continue;
            }
            const known = Object.keys(logic.default_extra_options);
            expect(Object.keys(options ?? {}).filter(option => ![...known, 'height', 'stop', 'apply', 'show', 'readonly', 'hide_header', 'on_error'].includes(option)),
                `options of ${operation}`).toEqual([]);
        }
        // the link that opens it, as the page does
        const data = decode_recipe_hash(encode_example(example, operation => get_defaults(loaded.operations.get(operation)?.default_extra_options ?? {})));
        expect(data.input).toBe(example.input ?? '');
        if (example.output === null) {
            return;
        }
        const report = await run_recipe_in_node(data, { clingo_run, operations: loaded.operations, no_network: true, allow_javascript: true, allow_python: true });
        expect(report.errors).toEqual([]);
        expect(format_models(report.output)).toBe(example.output);
    }, 20000);
});

it('the documentation has a short part, then the details', () => {
    for (const [file, text] of docs) {
        expect(text.split('§§§§').length, file).toBe(2);
    }
});
