import adapter from '@sveltejs/adapter-netlify';
import { mdsvex } from "mdsvex";
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
    // Consult https://kit.svelte.dev/docs/integrations#preprocessors
    // for more information about preprocessors
    preprocess: [
        vitePreprocess(),
        mdsvex({
            extensions: ['.md']
        })
    ],

    kit: {
        adapter: adapter({
            fallback: '/'
        }),
        alias: {
            $lib: './src/lib',
            '$lib/*': './src/lib/*'
        },
        csp: {
            mode: 'auto',
            directives: {
                'default-src': ['self'],
                'connect-src': ['*', 'data:'],
                'script-src': ['*', 'unsafe-eval'],
                'script-src-attr': ['*', 'unsafe-inline'],
                'worker-src': ['self', 'blob:'],
                'style-src': ['*', 'unsafe-inline'],
                'style-src-elem': ['*', 'unsafe-inline'],
                'img-src': ['*', 'data:', 'blob:'],
                'font-src': ['*'],
                'object-src': ['none'],
                'frame-src': ['none'],
                'frame-ancestors': ['none'],
                'base-uri': ['none']
            }
        }
    },

    compilerOptions: {
        // Runes mode everywhere except in libraries and in operations, which are migrated one at a time
        // (see SVELTE5_MIGRATION.md); there, runes mode is enabled by using runes. Can be removed when all is migrated.
        runes: ({ filename }) => {
            const path = filename.split(/[/\\]/).join('/');
            return path.includes('node_modules/') || path.includes('src/lib/operations/') ? undefined : true;
        }
    },

    extensions: ['.svelte', '.md']
};

export default config;
