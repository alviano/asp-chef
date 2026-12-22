# Migrating components to Svelte 5 runes

The project runs on Svelte 5, but most components still use the legacy syntax (`export let`, `$:`, `on:click`, `<slot>`).
Components are migrated one at a time; legacy and runes components work together.
This file collects the rules learned so far.

Status: every component is in runes mode. Outside `src/lib/operations/`, `svelte.config.js` forces it
(`compilerOptions.runes`), so legacy syntax there is a compile error; operations are in runes mode because they use
runes (`Filter.svelte` and `Output.svelte` are small examples).

## Using `migrate()` from `svelte/compiler`

The function behind `npx sv migrate svelte-5` gives a good first draft of a single file
(`migrate(source, {filename}).code`), but review it for:

- `run(() => ...)` from `svelte/legacy` for `$:` statements: replace with effects (see below).
- `$state(...)` for variables holding data owned elsewhere (stores, models): see "Do not proxy data owned elsewhere".
- `slot="name"` converted to `{#snippet name()}`: check that no variable named `name` is used in the other
  content of the same component, which the snippet would shadow (it broke `bind:value` in `InputPanel.svelte`);
  keep `slot="name"` in that case.
- `on:click` on components is left as is: use `onclick` (sveltestrap components spread it on their element).
- `attr="{expr}"` on components: drop the quotes (`attr={expr}`), quoted values will be stringified in the future.
- Declarations may be reordered: `$props()` is placed where the last `export let` was, which can be after code that
  reads a prop at initialization (a `ReferenceError` at runtime; `npm run check` reports "used before its declaration").
- A prop that the component never assigns is not `$bindable()`, even if a parent binds it (`bind:x`): that is an error
  at runtime; `npm run check` reports "Cannot use 'bind:' with this property".
- `bind:value={item}` on an `{#each}` item is an error in runes mode; when the bound component only displays the value
  (e.g., a readonly CodeMirror), pass it as a plain prop.
- Array/object state copied into options (`options.x = [...array]`) must be a snapshot (`$state.snapshot(array)`):
  a shallow copy keeps nested proxies, which cannot be sent to web workers.

## Migrating an operation

```svelte
<script module>                                   <!-- was: <script context="module"> -->
    import {Option, Recipe} from "$lib/recipe";
    const operation = "Output";
    export const default_extra_options = { /* unchanged */ };
    Recipe.register_operation_type(operation, async (input, options, index, id) => { /* unchanged */ });
</script>

<script>
    let {id, options, index, add_to_recipe, keybinding} = $props();   // was: export let ...

    let models = $state.raw([]);                  // data replaced as a whole: $state.raw, no deep proxy
    let text_value = $derived(Utils.flatten_output(models));          // was: $: text_value = ...

    function edit() {
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Input bind:value={options.height} oninput={edit} />             <!-- was: on:input={edit} -->
    {#snippet output()}                                               <!-- was: <div slot="output"> -->
        <div>...</div>
    {/snippet}
</Operation>
```

- Event handlers on components and elements: `onclick`, `oninput`, ... (sveltestrap components forward them to the DOM element).
- Do not `bind:` to a `$derived` value; pass it as a plain prop when the child only reads it (e.g., a readonly CodeMirror).
- `$state.raw` for models and other large data that is reassigned, never mutated: `$state` would proxy every atom.
- Content for `Operation.svelte`: default content as children, `{#snippet output()}` and `{#snippet description()}` for the named parts.

## Rules

### Options must be replaced, not mutated, from outside the operation

A runes component that binds or assigns a property of a prop (e.g., `bind:value={options.pattern}`) gets that prop
memoized by identity (`PROPS_IS_UPDATED`). If code outside the component mutates the same object in place and then
calls `recipe.set(...)`, the component (and `Operation.svelte`/`IngredientHeader.svelte` below it) does not update.

- Inside an operation, mutating its own `options` (bindings, `options.x = ...`) is fine if followed by `edit()`:
  in runes mode these mutations are not tracked, and the UI of the operation (e.g., `{#if options.algorithm ...}`)
  updates because `Recipe.edit_operation` stores a shallow copy of the options, which the operation receives as a new prop.
- Outside (the `Recipe` class, panels, modals), create a new options object: see `Recipe._toggle_common_option`.

Svelte warns `binding_property_non_reactive` in the browser console for these bindings: options are plain objects
from the `recipe` store, not `$state`. The warning is expected until the recipe store is moved to `$state`
(planned with the stores refactoring); at that point, `Recipe.process` must pass `$state.snapshot(...)` of options
to operations, as proxies cannot be sent to web workers.

### Slots: content received with `<slot>` from legacy components

Legacy components pass named content as legacy slots (`slot="value"`), which a runes component can only render with
`<slot name="value" />`; `{@render value()}` would not see them. `<slot>` also renders snippets passed by runes
components (Svelte sets `$$slots.value = true` and `<slot>` falls back to the `value` prop), so it serves both.
Mixing `<slot>` and `{@render}` in one component is a compile error.

`Operation.svelte` uses `{@render children?.()}`, `{@render output?.()}` and `{@render description?.()}`, as every
operation is migrated. `Popover.svelte` still uses `<slot>`: two callers pass `slot="value"` because a snippet named
`value` would clash with a variable `value` (the `value` prop of `Popover`, the bound `value` in `InputPanel.svelte`).

### Passing content to legacy components from runes components

`slot="..."` still works from a runes component, and snippets work too: a `<slot name="x">` in the child renders a
snippet `x`. Beware of children having a prop with the same name as a slot: `Popover.svelte` has both a `value`
(and `title`) string prop and slot, and tells a snippet apart from the string by its type.

### Side effects of `$:` statements

A legacy `$: f(a, b)` re-runs when `a` or `b` change, whatever `f` reads. An `$effect` would also depend on
everything `f` reads synchronously, so read the dependencies explicitly and call the function untracked:

```js
$effect.pre(() => {                     // .pre: runs before the DOM update, like `$:`
    const args = [$recipe_input, $encode_input];
    untrack(() => delayed_process(...args));
});
```

Use `$derived` for `$:` statements that only compute a value.

### Do not proxy data owned elsewhere

`$state(value)` creates a deep proxy: writes through it don't reach the original objects, and proxies cannot be sent
to web workers (`DataCloneError`). Use `$state.raw` for data owned by stores or replaced as a whole (the recipe in
`RecipePanel.svelte`, models in `AspChef.svelte` and `Output.svelte`, component constructors in
`+OperationsList.svelte`). As `$state.raw` compares by identity and stores are often updated in place,
`RecipePanel.svelte` copies each ingredient when the store changes, and compares ingredients by `id`.

### Don't call functions that write state in the template

`{#await load()}` runs `load()` in an effect: if `load()` reads and writes `$state` synchronously, the block
depends on that state and starts over at each write. Start the promise in the script (`const loading = load();`).

## Checks

- `tests/test.RunesInterop.ts` covers the behaviors above (in-place edits, header toggles, slot/snippet interop).
- `tests/test.Smoke.ts` adds every operation and fails on uncaught errors.
- Run `npm run check` and `npm run lint` on migrated files.
