# Handoff: Svelte 5 migration and follow-ups

Notes for continuing this work on another machine or in another Claude Code session.
Give this file to the new session ("read HANDOFF.md and continue"). Delete it once the work is merged.

## Branches

Each branch is based on the previous one; none of them is merged into `master`.

| Branch | Content |
|---|---|
| `svelte5/phase-0-tooling` | Working Playwright, vitest, ESLint flat config, usable svelte-check, smoke tests, CI |
| `svelte5/phase-1-spike` | `Operation`, `Filter`, `Output` in runes mode (legacy and runes operations coexist) |
| `svelte5/phase-2-shell` | App shell (`AspChef`, panels, modals, layout) in runes mode |
| `svelte5/phase-3-operations` | All ~155 operations in runes mode |
| `svelte5/phase-4-stores` | Stores replaced by `$state` (`src/lib/state.svelte.ts`), runes forced by config, known bugs fixed, type check with 0 errors and required in CI |
| `svelte5/deps-cleanup` | Unused dependencies removed, d3 versions pinned, build/test tools moved to devDependencies |
| `dumbo-svelte-0.6` | dumbo-svelte 0.3.1 → 0.6, DTDL Generate "Send to Pipeline" fixed, no `binding_property_non_reactive` warnings (current work) |

`SVELTE5_MIGRATION.md` has the rules learned during the migration (runes pitfalls, `migrate()` bugs, shared state).
Read it before changing components.

## Current state of `dumbo-svelte-0.6`

- dumbo-svelte 0.6 (the last Bootstrap release; 1.0 moved to Tailwind and daisyUI, see below).
  `src/lib/dumbo.ts` (typed re-exports) was removed: 0.6 has correct types.
  `svelte-awesome` removed (only old dumbo-svelte needed it); `locally-unique-id-generator` added (imported by
  `Popover.svelte` and `+TreeSpider.svelte`, it came only through old dumbo-svelte).
- `@DTDL/Generate`: "Send to Pipeline" stores the DTDL in the new option `dtdl`; the operation adds
  `__base64__("<DTDL>")` (the `predicate` option) to every model, as `Encode` does. Test: `tests/test.DTDLGenerate.ts`.
- Operations receive a reactive view of their options (`reactive_options` in `src/lib/state.svelte.ts`, used by
  `RecipePanel.svelte`); `Recipe.edit_operation` stores a plain `snapshot`. This removes the
  `binding_property_non_reactive` warnings, and `tests/test.Smoke.ts` now fails on that warning.
- Operations declare `options = $bindable()` and `RecipePanel.svelte` passes `bind:options` (getter/setter): without
  it, every `options.x = ...` in an operation warns `ownership_invalid_mutation` (see `SVELTE5_MIGRATION.md`).
  `tests/test.Smoke.ts` "Editing options" fails on that warning.
- `src/app.css`: `overflow: hidden` on `html` and `body`, so that popovers (attached to `<body>`) sticking out of the
  window don't make the page scrollable (horizontal scrollbar when hovering the operations panel).
- Markdown: `qrcode/1` links are matched by their `href="qrcode"` attribute, not by `${VITE_DOMAIN}/qrcode`, so QR
  codes are shown whatever the port of the dev server.
- CSP: `font-src` also allows `data:` (fonts injected by the browser or an extension were reported as violations).
- Full E2E run with these changes (except the Markdown/CSP fixes, checked by `tests/test.Markdown.ts` afterwards):
  280 passed, 2 flaky (`OptionEdits` k parameter, `ParseCSV` empty separator: passed on retry and with `retries: 0`
  when run alone; the machine was loaded by other browser checks).

## Next steps (decided or proposed)

1. Commit the work in progress on `dumbo-svelte-0.6` (E2E suite passed, see above).
2. dumbo-svelte 1.0, still to choose (1.0 needs Tailwind 4 + daisyUI 5; Bootstrap's `.modal` and `.tooltip` hide its
   dialogs and tooltips):
   - use 1.0 only for non-visual parts (keybindings, markdown, compression, svelte-sonner snackbar) and replace
     `Tooltip`, `AutoHideBadge`, `Confirm`, `Alert` with small Bootstrap components in asp-chef; translate the
     snackbar positions (`is-top-left` → `top-left`);
   - or move the whole app to Tailwind and daisyUI (large).
   Recipe URLs stay compatible: `compress`/`uncompress` produce the same format.
3. Proposed evolution (not started):
   - separate the logic of each operation (`Name.ts`) from its UI (`Name.svelte`): unit tests, a Node/CLI runner,
     lazy loading of operations (all are loaded at startup today);
   - version the recipe format, with migrations, so that old links keep working;
   - generate option forms from the `Option(...)` definitions.
4. Open question for the owner: Parse CSV now keeps `50%` as the string `"50%"` (was `real("0.5")`).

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
