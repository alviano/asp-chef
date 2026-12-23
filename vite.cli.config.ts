// Build of the command-line runner (src/lib/node/cli.ts): `npm run build:cli`, then `node build-cli/asp-chef.js --help`
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { pegjs } from './pegjs.vite.js';

export default defineConfig({
    plugins: [pegjs()],
    resolve: {
        alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) },
    },
    build: {
        // the command line, and the worker running clingo (started by the runner, from the same folder)
        ssr: true,
        outDir: 'build-cli',
        target: 'node22',
        emptyOutDir: true,
        rolldownOptions: {
            input: { 'asp-chef': 'src/lib/node/cli.ts', 'clingo-worker': 'src/lib/node/clingo.worker.ts' },
            output: { entryFileNames: '[name].js' },
        },
    },
});
