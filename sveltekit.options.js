// Options of SvelteKit and Svelte (vite.config.js), also used by ESLint
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// The only scripts of other sites that the page can run: exact files, as whoever publishes a script in an allowed folder or
// site could read the API keys and tokens with a recipe. src/lib/cdn.test.ts compares them with the addresses in the code
export const EXTERNAL_SCRIPTS = [
    'https://cdn.jsdelivr.net/npm/minizinc@4.6.1/dist/minizinc.mjs',
    'https://cdn.jsdelivr.net/npm/minizinc@4.6.1/dist/minizinc-worker.js',     // loaded by minizinc.mjs
    'https://cdn.jsdelivr.net/npm/tsparticles-confetti@2.12.0/tsparticles.confetti.bundle.min.js/+esm'
];

/** @type {Parameters<typeof import('@sveltejs/kit/vite').sveltekit>[0]} */
const options = {
    // Consult https://kit.svelte.dev/docs/integrations#preprocessors
    // for more information about preprocessors
    preprocess: [
        vitePreprocess()
    ],

    // The site has more versions of the app, each at its address (scripts/build-site.mjs): BASE_PATH is '/v1' or '/v2'
    paths: { base: /** @type {'' | `/${string}`} */ (process.env.BASE_PATH ?? '') },

    // a static site (no server functions): the app runs in the browser (ssr = false), every page is served by the
    // fallback page, as netlify.toml says
    adapter: adapter({
        fallback: 'index.html'
    }),
    serviceWorker: {
        // only @LLMs/Local AI Assistant needs it, and registers it: SvelteKit would download it (6 MB, with
        // web-llm) for every visitor
        register: false
    },
    // written in a <meta> of the page, where browsers ignore frame-ancestors: that one is a header in netlify.toml
    csp: {
        mode: 'auto',
        directives: /** @type {any} */ ({     // '*' is valid, but not in the types of SvelteKit
            'default-src': ['self'],
            'connect-src': ['*', 'data:'],
            // not '*': recipes can give HTML with a frame (<iframe srcdoc>, not covered by frame-src) whose scripts run
            // with the origin of the app
            'script-src': ['self', 'unsafe-eval', ...EXTERNAL_SCRIPTS],
            // no script in the attributes of HTML (onerror...): recipes, which come from anyone, can give HTML to libraries
            // (e.g., Tabulator), and a script of the page can read the API keys and tokens
            'script-src-attr': ['none'],
            'worker-src': ['self', 'blob:'],
            'style-src': ['*', 'unsafe-inline'],
            'style-src-elem': ['*', 'unsafe-inline'],
            'img-src': ['*', 'data:', 'blob:'],
            'font-src': ['*', 'data:'],
            'object-src': ['none'],
            'frame-src': ['none'],
            'frame-ancestors': ['none'],
            'base-uri': ['none'],
            // the app has no forms: one in the HTML of a recipe (e.g., with Tabulator) could send what is typed to another site
            'form-action': ['none']
        })
    },
    // the app does not use `updated` of $app/state: no request every hour to look for new versions
    version: { pollInterval: 0 },

    compilerOptions: {
        // Runes mode for the project, so that legacy syntax is a compile error; libraries choose their own mode
        runes: ({ filename }) => {
            const path = filename.split(/[/\\]/).join('/');
            return path.includes('node_modules/') ? undefined : true;
        }
    },

    extensions: ['.svelte', '.md']
};

export default options;
