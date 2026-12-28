// Build of the command-line runner (src/lib/node/cli.ts): `npm run build:cli`, then `node build-cli/asp-chef.js --help`.
// The output is also the npm package `asp-chef`: its package.json is made here, with the libraries that the code imports.
import { defineConfig, type Plugin } from 'vite';
import { globSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pegjs } from './pegjs.vite.js';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** package.json, README and licenses of the npm package. */
function npm_package(): Plugin {
    return {
        name: 'npm-package',
        generateBundle(_options, bundle) {
            const app = JSON.parse(read('./package.json'));
            // vite is imported only when running from the sources (tests); minizinc is found by path, not imported
            const names = new Set(['minizinc']);
            for (const chunk of Object.values(bundle)) {
                if (chunk.type !== 'chunk') continue;
                for (const name of [...chunk.imports, ...chunk.dynamicImports]) {
                    if (name in bundle || /^(node|https?):/.test(name) || builtinModules.includes(name) || name === 'vite') continue;
                    names.add(name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/'));
                }
            }
            const dependencies: Record<string, string> = {};
            for (const name of [...names].sort()) {
                const range = app.dependencies[name];
                if (range === undefined || range.includes(':')) {
                    this.error(`${name}: not in the dependencies of package.json, or not from the npm registry (bundle it: ssr.noExternal)`);
                }
                dependencies[name] = range;
            }
            const files: Record<string, string | Uint8Array> = {
                ...Object.fromEntries(['clingo.js', 'clingo.wasm', 'clingo64.js', 'clingo64.wasm', 'clingo-dl.js', 'clingo-dl.wasm', 'clingo-dl64.js', 'clingo-dl64.wasm', 'clingcon.js', 'clingcon.wasm', 'clingcon64.js', 'clingcon64.wasm', 'clingo-lpx.js', 'clingo-lpx.wasm', 'clingo-lpx64.js', 'clingo-lpx64.wasm', 'templates.json', 'LICENSES.txt'].map(name =>
                    [`clingo/${name}`, readFileSync(new URL(`./src/lib/clingo6/${name}`, import.meta.url))])),
                // the documentation of the operations, for `asp-chef mcp`
                ...Object.fromEntries(globSync('**/*.md', { cwd: new URL('./static/doc/', import.meta.url) }).map(name =>
                    [`doc/${name.replaceAll('\\', '/')}`, read(`./static/doc/${name}`)])),
                'package.json': JSON.stringify({
                    name: 'asp-chef',
                    version: app.version,
                    description: 'Run recipes of ASP Chef (pipelines for Answer Set Programming) from the command line, and let AI assistants work on them (MCP server)',
                    keywords: ['mcp', 'asp', 'answer-set-programming', 'clingo', 'asp-chef'],
                    homepage: 'https://asp-chef.alviano.net',
                    repository: { type: 'git', url: 'git+https://github.com/alviano/asp-chef.git' },
                    license: 'Apache-2.0',
                    type: 'module',
                    bin: { 'asp-chef': 'asp-chef.js' },
                    engines: { node: '>=22' },
                    dependencies,
                }, null, 2) + '\n',
                'README.md': read('./src/lib/node/README.md'),
                'LICENSE': read('./LICENSE'),
                'LICENSE-xlsx': read('./node_modules/xlsx/LICENSE'),    // bundled
                ...Object.fromEntries(['@modelcontextprotocol/server', 'zod', '@opentelemetry/api', 'ajv'].map(name =>
                    [`LICENSE-${name.split('/')[0].replace('@', '')}`, read(`./node_modules/${name}/LICENSE`)])),
            };
            for (const [fileName, source] of Object.entries(files)) {
                this.emitFile({ type: 'asset', fileName, source });
            }
        },
    };
}

export default defineConfig({
    plugins: [pegjs(), npm_package()],
    resolve: {
        alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) },
    },
    define: {
        // links are those of the public site, also if .env (or CI) sets a local one
        'import.meta.env.VITE_DOMAIN': JSON.stringify('https://asp-chef.alviano.net'),
        __CLI_VERSION__: JSON.stringify(JSON.parse(read('./package.json')).version),
    },
    ssr: {
        // xlsx: its package is not on the npm registry; the others: only a small part of them is used, by `asp-chef mcp`
        noExternal: ['xlsx', /^@modelcontextprotocol\//, 'zod', '@opentelemetry/api', 'ajv', 'ajv-formats',
            'fast-deep-equal', 'fast-uri', 'json-schema-traverse', 'require-from-string'],
    },
    build: {
        // the command line, and the workers running clingo, SWI Prolog and Python (started by the runner, from the same folder)
        ssr: true,
        outDir: 'build-cli',
        target: 'node22',
        emptyOutDir: true,
        copyPublicDir: false,
        rolldownOptions: {
            input: { 'asp-chef': 'src/lib/node/cli.ts', 'clingo-worker': 'src/lib/node/clingo.worker.ts', 'prolog-worker': 'src/lib/node/prolog.worker.ts',
                'python-worker': 'src/lib/node/python.worker.ts' },
            output: {
                entryFileNames: '[name].js',
                banner: chunk => chunk.name === 'asp-chef' ? '#!/usr/bin/env node' : '',
            },
        },
    },
});
