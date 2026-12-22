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
- **Not tested as a whole yet**: committed without a full E2E run (type check 0 errors, lint 0 errors, unit tests and
  build passed; the DTDL test passed and fails on the old code; 8 operations checked for the warning by hand).
  First thing to do: run `npm run test`, and look in particular at `tests/test.Smoke.ts`, which may reveal operations
  that still bind to non-reactive state (for example, options of a component not rendered by `RecipePanel`).

## Next steps (decided or proposed)

1. Run the full E2E suite on `dumbo-svelte-0.6` and fix what it finds.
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

- Install with `npm install --allow-remote=all` (or `npm ci --allow-remote=all`) under npm 12 or later: `xlsx` comes
  from the SheetJS CDN on purpose (npm stops at 0.18.5, which has known vulnerabilities). Plain `npm ci` deletes
  `node_modules` and then fails.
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
