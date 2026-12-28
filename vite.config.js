import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { mdsvex } from 'mdsvex';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { pegjs } from './pegjs.vite.js';
import sveltekit_options from './sveltekit.options.js';
import { forget_dragged } from './scripts/forget-dragged.js';
import { preload_home } from './scripts/preload-home.js';
import { link_preview } from './scripts/link-preview.js';

// The browser tests (tests/test.*.ts) also run in Node, with the recipe run by the Node runner: these files stand in for
// '@playwright/test' and tests/utils.js. Tests that look at the page itself stay in the browser only.
const in_node = (file) => fileURLToPath(new URL(`tests/node/${file}`, import.meta.url));
const browser_tests_in_node = {
    name: 'browser-tests-in-node',
    enforce: 'pre',
    resolveId(id, importer) {
        if (!importer || !/\/tests\/test\.[^/]*\.ts$/.test(importer)) {
            return null;
        }
        if (id === '@playwright/test') {
            return in_node('playwright.ts');
        }
        if (id === './utils.js') {
            return in_node('utils.ts');
        }
        return null;
    },
};
const BROWSER_ONLY_TESTS = [
    'test.Accessibility.ts', 'test.Selection.ts', 'test.SelectMany.ts', 'test.Tour.ts', 'test.TopBar.ts', 'test.Adding.ts', 'test.Finding.ts', 'test.Page.ts', 'test.Places.ts', 'test.Options.ts', 'test.StoreButtons.ts', 'test.ShortLinks.ts', 'test.GitHub.ts', 'test.ts', 'test.DTDLGenerate.ts', 'test.DTDLInstances.ts', 'test.DTDLKeys.ts', 'test.MCPAIAssistant.ts', 'test.MCPServer.ts', 'test.LocalAIAssistant.ts', 'test.RemoteAIAssistant.ts', 'test.RecipeScripts.ts', 'test.PrivacyPolicy.ts', 'test.InputPanel.ts', 'test.OptionEdits.ts', 'test.RunesInterop.ts',
    'test.Settings.ts', 'test.Smoke.ts', 'test.Theme.ts', 'test.Phone.ts', 'test.Tablet.ts', 'test.OperationGroups.ts', 'test.ErrorPlaces.ts', 'test.TemplateIngredients.ts',
    'test.Theories.ts',  // what the page downloads (in Node: src/lib/clingo.theories.test.ts)
    'test.Markdown.ts',  // checks the rendered page
    'test.Table.ts',     // sorting is done in the table, not in the output of the operation
    'test.Completion.ts',
    'test.Recipe.ts',    // implode/explode are buttons of the component (nested recipes: src/lib/node/runner.test.ts)
    'test.MiniZinc.ts',  // MiniZinc runs in the browser only
    'test.Javascript.ts', 'test.Python.ts', 'test.RegisterPython.ts', 'test.RegisteredUpdates.ts', 'test.RegisteredRecipes.ts',    // the web worker of the browser (in Node: src/lib/node/runner.test.ts)
    'test.Graph.ts', 'test.HelpPopover.ts', 'test.ImageCapture.ts',    // the drawing
    'test.SetTimeout.ts',    // an ingredient added to a recipe that already ran
    'test.Libraries.ts',     // stylesheets of the page
    'test.SurveyJS.ts',      // the form shown by the component
    'test.Timer.ts',     // the recipe runs again
    'test.Report.ts',    // a dialog of the app
    'test.IngredientHeader.ts', 'test.Routes.ts', 'test.Failures.ts',   // buttons and pages of the app
];

const config = defineConfig(({ command }) => {
    const isProduction = command === 'build';

    return {
        plugins: [pegjs(), tailwindcss(), mdsvex({ extensions: ['.md'] }), sveltekit(sveltekit_options), forget_dragged(), preload_home({ base: sveltekit_options.paths?.base }), link_preview({ base: sveltekit_options.paths?.base }), svelteTesting()],
        // SvelteKit 3 has no $lib of its own (for TypeScript it is in tsconfig.json)
        resolve: { alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) } },
        optimizeDeps: {
            exclude: isProduction ? ['swipl-wasm'] : [],
        },
        test: {
            // stylesheets of packages (e.g., the theme of highlight.js) are processed by Vite, not given to Node
            server: { deps: { inline: [/\.css$/] } },
            projects: [
                {
                    extends: true,
                    test: {
                        name: 'unit',
                        include: ['src/**/*.{test,spec}.{js,ts}'],
                        environment: 'jsdom',
                        globals: true,
                        setupFiles: ['@testing-library/jest-dom/vitest'],
                    },
                },
                {
                    extends: true,
                    plugins: [browser_tests_in_node],
                    test: {
                        name: 'recipes',
                        include: ['tests/test.*.ts'],
                        exclude: BROWSER_ONLY_TESTS.map(file => `tests/${file}`),
                        environment: 'node',
                    },
                },
            ],
        }
    };
});


export default config;
