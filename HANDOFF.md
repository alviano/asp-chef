# Handoff: separating the logic of operations from their UI

Notes for continuing this work on another machine or in another Claude Code session.
Give this file to the new session ("read HANDOFF.md and continue"). Delete it once the work is merged.

## History

The Svelte 5 migration (runes everywhere, shared state in `src/lib/state.svelte.ts`, dumbo-svelte 0.6, bindable
options) is merged into `master` (`7d2e34b`), and its branches are deleted. `SVELTE5_MIGRATION.md` has the rules
learned during the migration: read it before changing components.

## Plan (decided by the owner)

Separate the logic of each operation from its UI first, then adopt dumbo-svelte 1.0 on top. One branch per step,
each based on the previous one:

1. `refactor/operation-logic` (current): infrastructure, and 5 pilot operations with unit tests.
2. Migrate the other operations (mechanical for most; see "Special cases" below).
3. Lazy loading of the UI: the pipeline (and `/headless`) needs only `*.logic.ts`.
4. Node/CLI runner: recipe URL + input → output, with clingo-wasm in Node.
5. Versioned recipe format, with migrations, so that old links keep working.
6. Then dumbo-svelte 1.0 (needs Tailwind 4 + daisyUI 5; Bootstrap's `.modal` and `.tooltip` hide its dialogs and
   tooltips): either only its non-visual parts, with small Bootstrap replacements for `Tooltip`, `AutoHideBadge`,
   `Confirm`, `Alert`, or the whole app on Tailwind. Recipe URLs stay compatible (`compress`/`uncompress`).

Open question for the owner: Parse CSV now keeps `50%` as the string `"50%"` (was `real("0.5")`).

## Step 1: what is in place

- `src/lib/core/atoms.ts`: `Atom`, `Model`, the atom parser, `parse_atom(s)`, `predicates`, `rename_predicate`,
  `is_valid_predicate` (moved from `utils.ts`; `Utils.*` and `$lib/recipe` keep the old names as re-exports).
- `src/lib/core/operation.ts`: `Option`, `get_defaults`, and the contract of the logic of an operation:
  `OperationLogic` (`operation`, `default_extra_options`, `apply(input, options, context)`) and `OperationContext`
  (`index`, `id`, `show(data)` to the UI, `error(error, result?)`, `clingo`, `fetch` with the cache policy).
- `Recipe.load_operation_components` registers every `src/lib/operations/**/*.logic.ts` (before the components);
  `Recipe.operation_context` is the browser context; components receive `show` data with
  `Recipe.show_in_view(id, callback)`, which returns the function to call on destroy (return it from `onMount`).
- ESLint forbids UI imports (`svelte`, `*.svelte`, sveltestrap, dumbo-svelte, `$lib/recipe`, `$lib/utils`,
  `$lib/state.svelte`, workers) in `src/lib/core/` and `*.logic.ts`.
- Pilots: `Unique`, `Select Predicates`, `Markdown` (with `show`), `Search Models` (clingo, errors), `npm` (fetch).
  Unit tests next to them (`*.logic.test.ts`, `npm run test:unit`), with `test_context()` from
  `src/lib/core/testing.ts` (records `shown` and `errors`; clingo and fetch are given by the test).
- `tests/test.Smoke.ts` reads operation names from `.logic.ts` too.

## How to migrate an operation

1. Move the module script of `Name.svelte` to `Name.logic.ts`: `export const operation`, `default_extra_options`
   and `export async function apply(input, options, context)` (the old `(input, options, index, id)` callback).
2. Replace the environment with the context: `listeners.get(id)(x)` → `await context.show(x)`;
   `Recipe.set_errors_at_index(index, e, res)` → `context.error(e, res)`; `Utils.search_model(s)` →
   `context.clingo.search_model(s)`; `fetch(url, {cache: Utils.browser_cache_policy})` → `context.fetch(url)`;
   `Utils.parse_atom(s)` → `parse_atom(s)` from `$lib/core/atoms`.
3. In `Name.svelte`, the module script becomes `import * as logic from "./Name.logic"`, `const operation =
   logic.operation`, `export const default_extra_options = logic.default_extra_options` (not `export {x}` of an
   import: eslint-plugin-svelte reports it); the instance script imports what the module script imported for it
   (`Recipe`, `Utils`, `consts`, ...), and `listeners.set(id, f)` becomes
   `onMount(() => { if (id !== undefined) return Recipe.show_in_view(id, f); })`.
4. Add `Name.logic.test.ts`.

## Special cases for step 2

The context needs new parts for these (found by scanning the module scripts):

- Svelte/UI imports in the module script (6): `@dumbo/Casper`, `@dumbo/Pasta`, `@dumbo/PyQASP`, `@opa/OpaEval`,
  `@preview/@LLMs/LocalAIAssistant`, `@preview/@LLMs/RemoteAIAssistant`.
- Uncachable operations that change clingo or HTTP settings (7): `InvalidateCache`, `SetConfiguration`,
  `SetHTTPCachePolicy`, `SetOptimizationStrategy`, `SetSATPreprocessing`, `SetTransformationofExtendedRules`, `Timer`
  (a `context.config` for clingo options, timeout and cache policy).
- `Recipe` internals (7): `DecodeInput` (`process_input`), `Documentation` (`operation_doc`, `operations`),
  `InvalidateCache`, `Recipe` (nested recipes), `Restore`/`Store` (a `context.store`), `Timer`.
- Other module-level state shared with the UI (7): `@DTDL/Instances`, `Encode`, `GenerateCSV`, `Graph`,
  `Keybinding`, `Timer`, `UnreifyProgram`.

## Environment

- Install with `npm install --allow-remote=all` (or `npm ci --allow-remote=all`): `xlsx` comes from the SheetJS CDN
  on purpose (npm stops at 0.18.5, which has known vulnerabilities). Plain `npm ci` deletes `node_modules` and then
  fails. Node 24.15 or later is required (`isomorphic-dompurify`); npm 11.16 accepts `--allow-remote=all` too.
  npm blocks the install scripts of `canvas`, `core-js` and `esbuild`: nothing needs them (esbuild works without).
- After switching branch, check that `node_modules` matches the lockfile (e.g., `dumbo-svelte` 0.6 on this branch):
  a stale `node_modules` gives type errors on `$keydown` and `Tooltip`, and runs the tests on the old packages.
- `npm run test` is the real test suite (Playwright, ~280 tests, ~10 minutes); it installs Chromium first.
  The vitest files (`npm run test:unit`) are secondary.
- Other checks: `npm run check` (0 errors expected), `npm run lint` (0 errors, ~490 warnings), `npm run build`.
- The dev server runs on port 5188 (`npm run dev`), and Playwright reuses a server already on that port. If the IDE
  runs its own dev server there, run the tests on another port with a separate config
  (`VITE_DOMAIN=http://localhost:5199 npx vite dev --port 5199 --strictPort` as `webServer`, `baseURL` on 5199,
  `reuseExistingServer: false`). `VITE_DOMAIN` must match the port, or the Markdown QR code test fails.
- Don't edit files under `src/` while an E2E run is in progress: Vite reloads the modules and tests time out,
  which looks like flakiness.
- Flaky retries are mostly the `/headless` check under load. Before blaming a change, compare with the previous
  commit under the same load (a git worktree on its own port, `retries: 0`).

## Working agreements with the owner

- Commit only when asked; one branch per step, based on the previous one.
- Never commit `static/js_ATTEMPT_TO_CHANGE_CLINGO/` (an untracked experiment of the owner).
- Don't stop a dev server you didn't start.
