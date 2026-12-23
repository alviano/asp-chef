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
        ssr: 'src/lib/node/cli.ts',
        outDir: 'build-cli',
        target: 'node22',
        emptyOutDir: true,
        rollupOptions: {
            output: { entryFileNames: 'asp-chef.js' },
        },
    },
});
