# Handoff: separating the logic of operations from their UI

Status: **done**. All steps are merged into `master` (`ceb89aa`, pushed on 2026-12-23) and their branches are
deleted. This file stays as a record of how the code is organized now, and of what is still open (see "Open items").
Give it to a new Claude Code session that continues from here ("read HANDOFF.md").

## History

The Svelte 5 migration (runes everywhere, shared state in `src/lib/state.svelte.ts`, dumbo-svelte 0.6, bindable
options) is merged into `master` (`7d2e34b`), and its branches are deleted. `SVELTE5_MIGRATION.md` has the rules
learned during the migration: read it before changing components.

## Plan (decided by the owner)

Separate the logic of each operation from its UI first, then adopt dumbo-svelte 1.0 on top. One branch per step,
each based on the previous one (the branch names below are gone; the commits are in `master`'s history):

1. `refactor/operation-logic`: infrastructure, and 5 pilot operations with unit tests.
2. Migrate the other operations: `refactor/operation-logic-2` (111 operations, with a script) and
   `refactor/operation-logic-3` (14 more by hand, parallel loading, Encode). See "Step 2" below.
3. Lazy loading of the UI: the pipeline (and `/headless`) needs only `*.logic.ts`. `refactor/lazy-ui`, see
   "Step 3" below.
4. Node/CLI runner: recipe URL + input → output, with clingo-wasm in Node. `refactor/node-runner`, see
   "Step 4" below.
5. Versioned recipe format, with migrations, so that old links keep working. `refactor/recipe-format`, see
   "Step 5" below.
5b. Efficiency (asked by the owner before step 6): `refactor/efficiency`, see "Step 5b" below. With it, the browser
   tests also run in Node (see "Browser tests in Node"). Steps 1–5b merged into `master` as `4573c84`.
6. dumbo-svelte 1.0, the whole app on Tailwind 4 + daisyUI 5, keeping the Sandstone look:
   `refactor/dumbo-svelte-1`, see "Step 6" below. Merged into `master` as `ceb89aa`.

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

## Step 2: what is in place

- 130 operations have their logic in `Name.logic.ts`. Not migrated (they register their callback in the `.svelte` as
  before, which still works): `Documentation` (reads the registry of
  operations), `Recipe` (nested recipes: needs a pipeline runner in core, step 4), and the previews
  `@preview/@LLMs/LocalAIAssistant`, `@preview/@LLMs/RemoteAIAssistant` (they register from their component).
- The context also has: `notify`, more `clingo` calls, `config` (clingo timeout and options, cache policy,
  `remote_uuid`, `github_api_token`), `store`, `expand_mustache_queries`, `fetch_github_content`,
  `invalidate_cached_output`, `run_javascript`; `show(...data)` returns what the view returns (Image Capture);
  `uncachable` exported by the logic. `process_input` and the cache policies are in core.
- Helpers of a logic module that need the environment take `context` as first parameter. A component that calls
  such a helper must pass `Recipe.operation_context(index, id)` (Graph): calls from plain-JS components are not
  checked for the number of arguments.
- ESLint forbids, in logic: UI imports (also `@codemirror/*`), `$lib/recipe|utils|state.svelte`, workers, and the
  globals `window`, `document`, `localStorage`, `sessionStorage`, `navigator`, `location`.
- Operations are loaded with their logic in parallel (loading logic first made the startup slower, and
  `tests/test.OptionEdits.ts` time out after a reload: its `reload` now waits for the ingredient).

## Step 3: what is in place

- `Recipe.load_operation_components` loads the logic modules, and only the components of the 5 operations without a
  logic module (they register their operation). The registry (names, default extra options, documentation) comes from
  the logic modules. `/headless` and `/docs` load no other component.
- The other components are loaded when first needed: `Recipe.load_operation_component(name)` (async),
  `Recipe.operation_component(name)` (sync, undefined until loaded). `$lib/LazyOperation.svelte` renders the component
  of an ingredient (recipe panel, nested recipes), binding `options` through.
- The list of operations renders a plain `Operation` button from the registry (no component), and adds an ingredient
  with the default options (`Recipe.operation_default_extra_options`).
- Before processing, `AspChef` waits for the components of the ingredients (`Recipe.load_components_of_recipe`), so
  their views are mounted (Image Capture uses what its view returns). As a safety net (e.g., ingredients of nested
  recipes), data shown to an ingredient whose view is not mounted yet is kept and given to the view when it registers
  (`show_in_view`, after the next update of the page).

## Step 4: what is in place

- MiniZinc in Node: `src/lib/node/minizinc.ts` runs the browser build of the package `minizinc` in threads, through a
  small `Worker`. Its version in `package.json` (exact) and in the CDN address of `MiniZinc.logic.ts` must be the same.
- The command prints only the output on the standard output (`print` of `cli.ts`); `console.log` goes to the standard error.
- The first run of a recipe in the app does not wait for the baking delay; the output of a run stopped by a change is ignored.
- Accessibility: `tests/test.Accessibility.ts` runs axe on the main pages. The colors of the theme (`app.css`,
  `lib/ui/bootstrap.css`) are those of Sandstone, darkened to have contrast 4.5:1 with white and beige. Names for screen readers come
  from the title of `Popover` (icon buttons), the text before an `Input` in its `InputGroup`, and the `label` or the
  placeholder of `CodeMirror`; otherwise give an `aria-label`.
- An ingredient that fails gives a model with its message, not parsed: ingredients that run clingo pass it along
  (`error_of` in `core/atoms.ts`), so the output shows the first error. New operations that run clingo should too.
- Since version 2, an error stops the recipe there (`run_ingredients` in `core/pipeline.ts`): what operations put in the
  output with `context.error(error, result)` never gets to the next ingredient. With the common option
  `on_error: 'continue'` ("Go on if it fails"; not there otherwise), or a deprecated Remove Errors below, the recipe goes
  on without the models that failed. `ui.stopped_at` is where it stopped.
- Errors in what a component shows (`+Markdown.svelte`, charts...) are reported on the ingredient with `view_errors`.
- Files on GitHub (short links, ingredient `GitHub`): `fetch_github` in `core/helpers.ts` asks the API first (fresh, but 60
  requests per hour without a token), then raw.githubusercontent.com and jsDelivr if it answers 403 or 429.
  In the browser, `GitHub`, `List GitHub` and the short links of `Recipe` ingredients keep what they download for 5
  minutes (`context.remember`, `core/recent.ts`): a change of the input runs them again. `Set HTTP Cache Policy` can ask
  for fresh files; the button to reload the recipe forgets them.
- First visit: `Welcome.svelte` in the empty recipe panel (setting `tour`, saved in the browser) starts `Tour.svelte`, which
  cooks a small recipe; `/?tour` starts it in a new tab (icon in the navigation bar). Never with a recipe in the link.
- Dependabot (`.github/dependabot.yml`) proposes the updates every week; after one of Playwright, the Docker image of
  the machine running the browser tests must have the same version.
- npm package `asp-chef`: it is `build-cli/`, with the `package.json` made by `vite.cli.config.ts`; `npm run check:cli`
  installs and runs it. A tag `vX.Y.Z` equal to the version in `package.json` publishes it (job `publish` of `ci.yml`,
  npm trusted publishing). ApexCharts stays at 5: check the license of later versions before updating it.
- Command line: `npm run build:cli` (Vite, `vite.cli.config.ts`, output in `build-cli/`, ignored by git), then
  `node build-cli/asp-chef.js <recipe link> [-i <file>|-] [-e] [--json] [-s <server url>] [-v]` (`--help`). It needs
  the `node_modules` of the repository at run time (dependencies are not bundled). Exit status 2 when ingredients
  report errors.
- `src/lib/node/runner.ts`: `node_clingo_run` (the same Emscripten module as the web worker, `clingo.module.ts`, with
  the wasm of clingo-wasm), `load_operations` (a logic module that fails is reported, not fatal), `run_recipe_in_node`
  (the context in Node). Tests: `src/lib/node/runner.test.ts` (real operations, real clingo).
- Moved to core, with `Utils` delegating (same names for the components): `core/clingo.ts` (the clingo calls, on top of a
  function running clingo), `core/mustache.ts` (the Mustache engine and its grammar, unchanged),
  `core/recipe_format.ts` (`compress`/`uncompress`, as in dumbo-svelte; decoding links, short links),
  `core/pipeline.ts` (`run_recipe`, output formats), `fetch_github_content` in `core/helpers.ts`.
- The helpers of operations are UI-free: `Dumbo.fetch` and `Opa.fetch` take the context (`config.server_url`, new);
  `LLMs.access_api_key` takes a confirm function (`Utils.ask` in components), and the logic uses `context.api_key`.
  ESLint applies the logic rules to them and to `src/lib/node`.
- New dependency: `pako` (was already installed, by dumbo-svelte).

## Step 5: what is in place

- Links record the version of the format (`version`, now 1): `core/recipe_format.ts`, `RECIPE_FORMAT_VERSION` and
  `MIGRATIONS` (`MIGRATIONS[n]` turns version n into n + 1; links without a version are version 0). Every way of
  reading a recipe migrates it (`decode_recipe_json`: the app, /open, /headless, /safe-open, nested recipes, Node);
  a link of a newer format is refused with a clear message.
- To change what an old link would do (rename an operation or an option, change a default): append a migration and
  increment `RECIPE_FORMAT_VERSION`; never change a published migration. Tests: `core/recipe_format.test.ts`; the
  README tests open old links (version 0).
- Links come from anyone: `decode_recipe_json` checks the recipe after the migrations (`check_recipe_json`: ingredients
  with an operation and options, input of the right kind) and refuses it with a message; without the check, the page
  crashed ("500 Internal Error"). Missing or repeated ids are replaced when the page opens the link (`with_unique_ids`).
  Missing options are not filled with the defaults, which could change what an old link computes: the interface must
  accept `undefined` (no fallback in `$bindable`, if bound to an option). If an interface fails anyway, the boundary in
  `LazyOperation` shows the error in place of that ingredient only.

## Step 5b: what is in place

Measured with `scripts/measure-performance.mjs` (production build, `vite preview`, Chromium, median of 5):

| | before (step 5) | after |
|---|---|---|
| startup (operations listed) | 2.06 s | 0.78 s |
| JavaScript at startup | 14.1 MB, 184 files | 1.6 MB, 44 files |
| `/headless`, Aquarium recipe | 2.54 s | 0.88 s |
| large recipe (Fortress) in the app | 1.41 s | 0.31 s |

- Large libraries are imported when an operation runs: SWI-Prolog (6.7 MB), xlsx (Parse/Generate CSV), MiniZinc
  (from a CDN), ajv (DTDL). Keep it so: a static import in a logic module is loaded at startup.
- The 2 preview AI assistants have logic modules: their components (with web-llm, 5.8 MB) are loaded only when used.
  They also no longer re-register their operation (each one gets its own input).
- The logic modules are bundled in one file (eager glob in `Recipe.load_operation_components`).
- The Mustache parser is generated on first use. `/headless` no longer loads an unused clingo from a CDN.
- Left for step 6: markdown-it with highlight.js (0.9 MB, inside dumbo-svelte) and CodeMirror (0.4 MB, the app).

## Step 6: what is in place

- Bootstrap (CDN CSS/JS, `static/bootstrap.min.css`) and `@sveltestrap/sveltestrap` are gone. The app uses
  Tailwind 4 (`@tailwindcss/vite`), daisyUI 5 and dumbo-svelte 1.0 (snackbars without `is-` in positions,
  `error` instead of `danger`).
- `src/lib/ui/`: the components the app used from sveltestrap, with the same API (props, `isOpen`/`toggle`, `color`
  with extra classes, `bind:value`/`checked`/`group`), on daisyUI. Imports moved mechanically to `$lib/ui`; logic
  modules must not import it (ESLint).
- The look: a daisyUI theme "sandstone" in `src/app.css` (colors, square corners, Roboto), and
  `src/lib/ui/bootstrap.css`, the Bootstrap classes still in the markup (grid, utilities, input groups, cards,
  alerts, tables, nav, progress...). daisyUI emits its components in the utilities layer: overrides of `.btn`,
  `.input`, `.select`, `.badge` are there too, with doubled classes. daisyUI's card, table, navbar, collapse,
  progress, alert, stat are excluded (Bootstrap's versions are used).
- `$lib/Popover.svelte` (the help popovers) is rendered in `<body>` with fixed position, kept inside the window;
  it keeps the `popover` class (tests use it).
- Pitfalls met (keep in mind when restyling): Bootstrap's spacing utilities are `!important` (so they are here: they
  must win over component rules); theme radii need a unit (`0rem`: daisyUI computes with them); Sandstone makes only
  navbar/tab links uppercase; dumbo's `Tooltip` is inline (`class="d-block"` to stretch its content).
- Checked with screenshots against the Bootstrap version (home, privacy banner, Fortress, Billy the Kid, popovers,
  options modal, ingredients with selects/switches/ranges).

## Browser tests in Node

`npm run test:unit` runs two vitest projects: `unit` (`src/**/*.test.ts`) and `recipes`, the browser tests
`tests/test.*.ts` run in Node (115 tests, a few seconds). `vite.config.js` maps their imports of `@playwright/test` and
`./utils.js` to `tests/node/`: there, `TestRecipe` has the methods of `tests/utils.ts`, each one adding an ingredient
with the options that the browser test sets through the UI, and `output` runs the recipe with the Node runner
(texts compared as Playwright's `toHaveText` does: whitespace collapsed). When a helper is added to `tests/utils.ts`,
add it to `tests/node/utils.ts` too. Tests that look at the page stay browser-only (`BROWSER_ONLY_TESTS`).
The Node runner now adds errors to the output as the browser does (`context.error(error, result)`).

## After the refactoring: one recipe engine (`refactor/shared-engine`)

- `core/pipeline.ts` runs recipes everywhere: `run_recipe` (input text) and `run_ingredients` (models), with an
  `apply` function and optional hooks (`aborted`, `starting`, `cached_output`, `computing`, `computed`). Errors that
  stop a recipe are `RecipeError`s, with `where` (`Input`, `#2. Search Models`) and the original error as `cause`.
- The browser (`Recipe.process`, also used by `/headless`) passes its cache of outputs, the processing index and
  aborting as hooks, and turns a `RecipeError` into the "Unrecoverable Error in ..." model, as before. Node uses
  `logic_apply(operations, context)`.
- Nested recipes (`Recipe.logic.ts`) run their ingredients with the engine too (`context.run_ingredients`; short
  links with `context.expand_short_link`), so they also work in Node. The component gets the URL and the
  ingredients with `show_in_view`.
- Parse CSV maps percentages to numbers again (`50%` is `real("0.5")`, decided by the owner).

## Startup speed (`refactor/startup-speed`)

Measured as in step 5b (median of 5):

| | before | after |
|---|---|---|
| startup (operations listed) | 0.90 s | 0.69 s |
| JavaScript at startup | 1.6 MB | 1.0 MB (with the preload of Markdown, which starts at the end of startup) |
| `/headless`, Aquarium recipe | 1.27 s | 0.71 s |
| large recipe (Fortress) in the app | 0.30 s | 0.26 s |

- `Utils` no longer extends dumbo-svelte's `Utils`, which bundled all of dumbo's helpers: it imports them from
  their modules (`dumbo-svelte/dialogs`, `/misc`, `/compress`). Don't import dumbo's `Utils` again.
- Markdown (markdown-it, highlight.js, DOMPurify: `dumbo-svelte/markdown`) is loaded by `$lib/markdown.svelte.ts`
  on first use, and preloaded once the operations are loaded. `Utils.render_markdown` stays synchronous for
  templates: it gives `''` until the module is loaded, then templates render again (the module is a `$state`).
  Code outside templates awaits `Utils.render_markdown_async` (`Recipe.operation_doc`, the Markdown operation).
- The grammars of atoms and Mustache queries are in `src/lib/core/*.pegjs`, compiled at build time by
  `pegjs.vite.js` (a Vite plugin, also in the CLI config): pegjs is not shipped, and no parser is generated at
  startup. Edit the `.pegjs` files (`§` is `consts.SYMBOLS.MODELS_SEPARATOR`, written literally).
- Loaded on use: really-relaxed-json (`parse_relaxed_json` is now async), js-yaml (`Utils.download` and
  `Recipe.ingredients_to_yaml` are now async). lodash is imported per function (`lodash/sortBy`).
- CodeMirror (0.4 MB) still loads at startup: the input panel shows an editor at once.

## Tests (`refactor/tests`)

- `tests/test.DTDLGenerate.ts` was flaky because of a bug: `@DTDL/Generate` recreated its view (`{#key inputData}`) at
  each run of the recipe, discarding what the user generated. The view is no longer keyed; a new test changes the
  input after generating. Other operations keep `{#key model}`: their views only display the output.
- CI runs the unit tests (`svelte-kit sync`, `vitest run`) right after `npm ci`, before the browser and the build.
- New unit tests: `$lib/markdown.svelte.ts` (loading, sanitizing, ASP highlighting), Table's logic.
- `tests/test.Recipe.ts` stays browser-only: implode/explode are buttons of the component; nested recipes are tested
  in Node in `src/lib/node/runner.test.ts`.

## Code quality (`refactor/code-quality`)

Lint warnings 584 → 125, no errors:
- The options of an operation are typed from its defaults: `apply(input, options: Options<typeof
  default_extra_options>, context)`. `Option` infers the type of an option from its default (`''` is a string, `[]`
  a list of strings); give it for other values: `Option<[string, string][]>([], ...)`, `Option<RequestCache>(...)`.
  Type tests: `core/operation.types.test.ts`. In unit tests, `options_of(default_extra_options, {...})` gives full
  options. Typing found options read but never declared (JSON Path `number`/`raises`, DTDL Analysis/Debug `echo`):
  they were always undefined; the code now says what it did.
- Every `{#each}` has a key: the value for lists unique by construction (predicates, operation names, object keys),
  the ingredient id for the recipe, the index otherwise (same behavior as before).
- `_` marks what is unused on purpose (ESLint ignores it); unused imports, variables and dead functions removed
  (`Recipe.remappable_predicate_in_remove_recipe_operation`, which returned a function instead of calling it).
- Effects that read values only to depend on them use `track(...)` (`$lib/track.ts`).

## Open items

- Lint: 0 errors, 125 warnings: 64 `any` in shared code (`dtdl.ts`, `recipe.ts`, `recipe_format.ts`...), 19
  `{@html}` (Markdown, sanitized), and a few small ones.

## Node runner, continued (`refactor/node-runner-2`)

- clingo runs in a worker thread (`src/lib/node/clingo.worker.ts`, the same module as the browser's web worker): a run
  that exceeds the timeout is stopped by terminating the worker (the next run starts a new one), with the browser's
  message. The timeout is `clingo_timeout` (default 5 s; CLI `-t`), changed by Set Timeout ingredients. The CLI build
  emits `clingo-worker.js` next to `asp-chef.js`; from the sources (tests), the runner bundles the worker with Vite's `build`.
  An idle worker does not keep the process alive.
- JavaScript operations run in Node only if allowed (`allow_javascript`, CLI `--allow-javascript`): unlike the
  browser's web worker, a worker thread is not a sandbox, the code runs with the rights of the user. They run in a
  worker thread, as in the browser, stopped at the clingo timeout (the browser has no limit: a CLI must not hang).

## A static site (`refactor/static-adapter`)

- `@sveltejs/adapter-static` instead of `adapter-netlify`: no server functions on Netlify (the Netlify adapter
  added one, `sveltekit-render`, which served every page, only to return the shell of the app: `ssr = false`).
  `build/` is plain files; every path that is not a file gets `index.html` (`[[redirects]]` in `netlify.toml`, which
  also keeps the one-year cache of `/_app/immutable/*`). adapter-static 3.x: 4.x is for SvelteKit 3.
- Checked on the build, served as Netlify will: `/`, `/headless#...`, `/open#;...`, `/safe-open#...`, `/docs`, `/doc`,
  `/privacy-policy`, an unknown path (the app's 404 page). `vite preview` serves the build too (without the Netlify
  rules: unknown paths are a 404 of the server).

## Loading (`refactor/loading`)

Measured with `scripts/measure-performance.mjs` on `build/` served as Netlify does (`scripts/serve-build.mjs`),
median of 5. Earlier measures used `vite preview`, which serves other HTML (see the script): compare with these.

| | before | after |
|---|---|---|
| startup (operations listed) | 0.65 s | 0.30 s |
| `/headless`, Fortress recipe | 1.21 s | 0.45 s |
| `/headless`, Aquarium recipe | 0.68 s | 0.33 s |
| large recipe (Fortress) in the app | 0.25 s | 0.24 s |

- No stylesheets from CDNs: the app waited for them (scripts wait for the stylesheets before them), about 0.3 s.
  Fonts (`@fontsource/*`: Roboto, Paytone One, Rock Salt) and Bootstrap Icons (now 1.13: `bi-robot` and
  `bi-database-fill-gear` were blank with 1.5) are imported by `+layout.svelte`; their files are fetched when used.
  KaTeX's stylesheet is imported by the Markdown operation (the copy of KaTeX that renders the math), the theme of
  highlight.js with the Markdown module. Font Awesome is gone (one icon, now `bi-robot`).
- The documentation of an operation (`static/doc/*.md`) is fetched on first use (`Recipe.operation_doc`), not at
  startup: 136 requests less, which competed with the scripts.
- Vitest: stylesheets of packages are processed by Vite (`server.deps.inline`), Node can't import them.

## Failures and headers (`fix/run-and-load-errors`, `fix/loading-and-headers`)

- Outputs computed by a run are cached only for the ingredients before the first one changed during the run
  (`Recipe.stale_from`). `Recipe.invalidate_cached_output` says that the recipe changed; an operation clears the
  cache from itself on with `context.invalidate_cached_output`.
- clingo is loaded by a message of its own (`init`), outside the timeout; failures of loading, of the worker and of the
  remote server are reported as such. JavaScript operations no longer wait for a polling interval (100 ms each).
- The service worker (6 MB, web-llm) is registered only by @LLMs/Local AI Assistant (`serviceWorker.register: false`).
- Local AI Assistant: `local_engine.ts` (the model, in the service worker: the browser stops it when idle, and messages
  on the channel do not wake it: `wake_worker`), `local_model_errors.ts` (errors of the worker are text, not Error),
  `local_assistant_prompt.ts` (what the model is told, within its context; no imports, so it can be measured outside the
  app). A model lost with the GPU needs a new engine in the worker (`KITCHEN_NEW_ENGINE`): web-llm cannot unload it. `tests/test.LocalAIAssistant.ts` has a
  service worker made for the test, which speaks the protocol of web-llm.
- Remote AI Assistant: `remote_llm.ts` (requests, streams and errors of the servers), `assistant_context.ts` (the recipe, for
  both assistants). The input and the models go to the server only if the user turns it on, or accepts at each request;
  what looks like a key is sent only after a question (`secrets_of`).
- `asp-chef mcp` (`src/lib/node/mcp.ts`, tools; `mcp_bridge.ts`, connection with the page, no imports so that browser tests use it):
  the page tells which commands it executed (`results`), and waits for the recipe as long as the server says (`wait_ms`).
  Version 1 of the app sends no `results`: there any message is taken as the result. Recipes run in another process
  (`run_apart` in `cli.ts`): no network, no keys, one minute. The MCP library is bundled in the npm package.
- MCP AI Assistant: another server (pit0500/asp-chef-mcp-server) waits 3 seconds for the first `/sync` after a command, and gives its
  `errors` to the model as the result: while commands are executed nothing else is sent. The context starts after the
  ingredients that were before it at the connection (`context_start`).
- `frame-ancestors` is a header in `netlify.toml`: in the `<meta>` written by the static adapter, browsers ignore it.
  Missing files under `/_app/` are a 404. `scripts/serve-build.mjs` does the same: keep them aligned.
- Tests: `tests/test.Failures.ts`, `tests/test.Javascript.ts`.

## Libraries from CDNs (`fix/pin-libraries`)

- The stylesheets of TreeSpider and Tabulator come from the installed packages (they were on unpkg: `@latest`, and an
  older version than the bundled Tabulator). Still from a CDN, with a fixed version: MiniZinc (22 MB) and
  tsparticles-confetti. `src/lib/cdn.test.ts` refuses libraries of a CDN without a fixed version.
- To update MiniZinc, change the version in `MiniZinc.logic.ts` and in `EXTERNAL_SCRIPTS` (`sveltekit.options.js`), and run
  `tests/test.MiniZinc.ts`.
- The page can run only its own scripts and `EXTERNAL_SCRIPTS`, exact files (`script-src`): with `*`, the HTML of a recipe
  could load a script in an `<iframe srcdoc>`, which has the origin of the app, and read the API keys and tokens. JavaScript
  ingredients still import from any site: they run in workers of blobs or files, not in the page.

## CI (`ci/split-tests`)

- Two kinds of jobs, in parallel: `checks` (unit tests, lint, build, type check) and `e2e`, the browser tests in 4 parts
  (`playwright test --shard=n/4`), each on its own runner. Before, one job took 12 minutes, 10 of them for these tests.

### Live site, every day (`.github/workflows/live.yml`)

- `scripts/check-live.mjs [origin]` opens the published site in Chromium: a small recipe, `/s` and every short link in it
  (tutorials must show their text, and their videos must be reachable), and `npx asp-chef@latest`. The tests run on the
  code of the repository, so they cannot see a problem of the published site (as `/s` broken with every test passing).
- What fails is tried again after 3 minutes (`RETRY_SECONDS`); if it still fails, the job fails and GitHub notifies.
  Pictures of the failures are in the artifact `live-site`. It is not a required check of `master`.
- GitHub disables scheduled workflows after 60 days without activity in the repository: enable it again from Actions.
- `scripts/install-browser.sh`: an attempt stopped by `timeout` left `apt-get` (root) running with the lock of dpkg, so the
  next attempts failed at once; now it is stopped before trying again.

## clingo 6 (`release-2.0`)

- Version 2 runs clingo 6, built here with Lua by `clingo6/build.sh` (see `clingo6/README.md`): `src/lib/clingo6/` has the
  result, in the repository, as Netlify and CI do not build it. `/v1` keeps clingo-wasm 0.6.0 (clingo 5.8.1).
- Two versions: `clingo` (up to 4 GB of memory) and `clingo64` (up to 16 GB, a bit slower, not in all browsers), chosen with
  `settings.clingo_64` or `--more-memory`.
- The app speaks the language of clingo 5, as a remote server may have it: `src/lib/clingo.module.ts` changes programs,
  options and reified programs for clingo 6 (`src/lib/core/clingo6.ts`).
- `--convert=...` needs `--outf=3`; a wrong option gives an exit status and no JSON. `ClingoCalls` skips the witnesses that
  are only bounds.
- `clingo.wasm` is an asset of the worker, with a hash in its name: it always matches the code that loads it, also in pages
  opened before a deploy, and browsers keep it.
- Decimals (`1.5`) and weights of 64 bits are ours: `clingo6/decimals.patch`, described in `clingo6/README.md`. It has to be
  adapted when clingo is updated.
- To update clingo: change the commit in `clingo6/build.sh`, run it, then the unit tests and the full suite, and compare the
  short links. Another version can find another model first, when a recipe asks for one of many.

## Known gaps

- In Node: remote JavaScript operations (registered with
  `@config/Register Javascript`), the remote clingo server. Operations that only show data do nothing (no UI), as in
  `/headless`.
- Servers: use `ask_server` (`core/ask_server.ts`), which reports what the server says, and what to do if it is not reachable.
  Browsers ask for the permission to access `localhost` (tests with Playwright: `permissions: ['local-network-access']`).
- Not migrated (see step 2): Timer, Documentation, the 2 preview AI assistants (partly).

## Environment

- Install with `npm install --allow-remote=all` (or `npm ci --allow-remote=all`): `xlsx` comes from the SheetJS CDN
  on purpose (npm stops at 0.18.5, which has known vulnerabilities). Plain `npm ci` deletes `node_modules` and then
  fails. Node 24.15 or later is required (`isomorphic-dompurify`); npm 11.16 accepts `--allow-remote=all` too.
  npm blocks the install scripts of `canvas`, `core-js` and `esbuild`: nothing needs them (esbuild works without).
- After switching branch, check that `node_modules` matches the lockfile (e.g., `dumbo-svelte` 1.0 with Tailwind and
  daisyUI): a stale `node_modules` gives type errors, and runs the tests on the old packages. A dev server started
  before a change of dependencies or of `vite.config.js` serves a broken page: restart it (and, if needed, delete
  `node_modules/.vite`).
- `npm run test:browsers` runs it in Firefox and WebKit on the production build (`playwright.browsers.config.ts`, job
  `browsers` of CI). Error messages of the browser differ: do not test Chromium's words only.
- `npm run test` is the full test suite (Playwright, ~280 tests, ~8 minutes); it installs Chromium first.
  `npm run test:unit` (vitest, ~150 tests, seconds) runs the unit tests and the browser tests that can run in Node:
  run it first.
- Other checks: `npm run check` (0 errors expected), `npm run lint` (0 errors, ~580 warnings), `npm run build`.
- The dev server runs on port 5188 (`npm run dev`), and Playwright reuses a server already on that port. If the IDE
  runs its own dev server there, run the tests on another port with a separate config
  (`VITE_DOMAIN=http://localhost:5199 npx vite dev --port 5199 --strictPort` as `webServer`, `baseURL` on 5199,
  `reuseExistingServer: false`). `VITE_DOMAIN` must match the port, or the Markdown QR code test fails.
- Don't edit files under `src/` while an E2E run is in progress: Vite reloads the modules and tests time out,
  which looks like flakiness.
- Flaky retries are mostly the `/headless` check under load. Before blaming a change, compare with the previous
  commit under the same load (a git worktree on its own port, `retries: 0`).


## Versions of the app in the site

The site has two versions of the app, so that 2.0 changes the interface without touching published recipes:

| Address | From | Recipes |
|---|---|---|
| `/` | `master` | from version 2 |
| `/v1/` | branch `v1` | version 0 and 1 (links without a version are version 0) |

`/v2/` was the preview of 2.0, from the branch `v2`: it redirects to `/` (`netlify.toml`), and its links keep working.

- `scripts/build-site.mjs` (`npm run build:site`, run by Netlify) builds this folder with `VITE_ALL_VERSIONS=true`, then
  clones the branch `v1` and builds it, also with `BASE_PATH=/v1`. It takes its latest commit: **a fix in `v1` is on the
  live site at the next deploy of `master`**, or with "Trigger deploy" in Netlify.
- `src/lib/core/versions.ts` (here and in `v1`) says which app opens a link. Without `VITE_ALL_VERSIONS` (development,
  tests) an app opens old recipes by migrating them.
- Short links (`expand_short_link`): `<path>.url` is for the current version. If its recipe is too new for the app that
  reads it (`/v1`), the app asks for `v1/<path>.url`, so an updated link can keep the recipe it had: recipes of version 1
  that load it still work. The second file is asked only then, as GitHub limits the requests. It is in a folder
  because recipes list the files of a folder (the steps of a tutorial). `/v1/s/<path>` opens it, too.
  Saving a short link from the app over one of an older version keeps the old one there, and one of an older
  version is saved there if the link is newer (`save_short_link`); a path cannot begin with `v1/`, `v2/`, ...
- `v1` is frozen: only fixes. Its button "Open in the new version" opens a copy, saved with version 2.
- Settings and API keys are shared by the versions (same origin): do not rename or change the format of the keys in
  `localStorage`.
- Pages already open look every hour, and when the user is back to them, for a new version, and offer to reload
  (`UpdatedNotice.svelte`, not in development). A version is its number and commit (`version_name` in
  `sveltekit.options.js`), so a rebuild of the site is announced only by the versions that changed. `/v1` has no notice.
- Try the site: `VERSIONS_FROM=$PWD npm run build:site && node scripts/serve-build.mjs`, then
  `node scripts/check-live.mjs http://localhost:5199`.

## Working agreements with the owner

- Commit only when asked; push only when asked (`netlify.toml` has a production context: a push to `master` may deploy).
- Work on a branch; when a change has steps, one branch per step, based on the previous one.
- Never commit `static/js_ATTEMPT_TO_CHANGE_CLINGO/` (an untracked experiment of the owner).
- Don't stop a dev server you didn't start.
