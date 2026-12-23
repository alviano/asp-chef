import js from '@eslint/js';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import svelteConfig from './sveltekit.options.js';

export default [
    {
        ignores: [
            'build/', 'build-cli/', '.svelte-kit/', '.netlify/', 'node_modules/', 'static/', 'test-results/', 'extras/',
            'src/lib/clingo.module.ts'  // adapted from clingo-wasm, keep it close to upstream
        ]
    },
    js.configs.recommended,
    ...tseslint.configs['flat/recommended'],
    ...svelte.configs.recommended,
    prettier,
    ...svelte.configs.prettier,
    {
        languageOptions: {
            globals: { ...globals.browser, ...globals.node }
        }
    },
    {
        files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
        languageOptions: {
            parserOptions: {
                parser: tsparser,
                extraFileExtensions: ['.svelte'],
                svelteConfig
            }
        }
    },
    {
        // Baseline: rules violated by existing code are warnings, to be fixed gradually (mostly by the runes migration).
        // Any other rule of the recommended configs is an error, so new violations fail `npm run lint`.
        rules: {
            '@typescript-eslint/ban-ts-comment': 'warn',
            '@typescript-eslint/no-explicit-any': 'warn',
            '@typescript-eslint/no-this-alias': 'warn',
            '@typescript-eslint/no-unused-expressions': 'warn',  // dependency reads in `$effect.pre` (ex `$:` statements)
            // `_` marks what is unused on purpose (parameters of a shared signature, placeholders, omitted properties)
            '@typescript-eslint/no-unused-vars': ['warn', {
                argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', ignoreRestSiblings: true,
            }],
            'no-case-declarations': 'warn',
            'no-empty': 'warn',
            'no-useless-assignment': 'warn',
            'no-useless-escape': 'warn',
            'prefer-const': 'warn',
            'prefer-rest-params': 'warn',
            'prefer-spread': 'warn',
            'preserve-caught-error': 'warn',
            'svelte/no-at-html-tags': 'warn',
            'svelte/no-dom-manipulating': 'warn',
            'svelte/no-navigation-without-resolve': 'warn',
            'svelte/no-reactive-reassign': 'warn',
            'svelte/no-useless-mustaches': 'warn',
            'svelte/prefer-svelte-reactivity': 'warn',
            'svelte/require-each-key': 'warn'
        }
    },
    {
        // `let {...} = $props()` and `let x = $derived(...)` are idiomatic: the svelte rule does not report them
        files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
        rules: {
            'prefer-const': 'off',
            'svelte/prefer-const': 'warn'
        }
    },
    {
        // the logic of operations runs without UI (unit tests, Node): see src/lib/core/operation.ts
        files: ['src/lib/core/**/*.ts', 'src/lib/node/**/*.ts', 'src/lib/operations/**/*.logic.ts',
            // helpers imported by the logic of operations
            'src/lib/operations/@dumbo/dumbo.ts', 'src/lib/operations/@opa/opa.ts', 'src/lib/operations/@DTDL/dtdl.ts',
            'src/lib/operations/@LLMs/llms.ts'],
        ignores: ['**/*.test.ts'],
        rules: {
            'no-restricted-globals': ['error',
                ...['window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'location'].map(name => ({
                    name, message: 'Logic must get the environment from its OperationContext.',
                })),
            ],
            'no-restricted-imports': ['error', {
                patterns: [
                    {group: ['*.svelte', 'svelte', 'svelte/*', '$lib/ui', '$lib/ui/*', 'dumbo-svelte', '@codemirror/*'], message: 'Logic must not depend on the UI.'},
                    {group: ['$lib/recipe', '$lib/utils', '$lib/stores', '$lib/state.svelte', '$lib/*.svelte'], message: 'Logic must get the environment from its OperationContext.'},
                    {group: ['*?worker'], message: 'Logic must use OperationContext.clingo.'},
                ],
            }],
        }
    }
];
