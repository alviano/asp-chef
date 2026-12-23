# Migrating components to Svelte 5 runes

The project was migrated from the legacy Svelte syntax (`export let`, `$:`, `on:click`, `<slot>`, stores) to runes.
This file collects the rules learned while migrating, which also apply to new components.

Status: every component is in runes mode, and `sveltekit.options.js` forces it (`compilerOptions.runes`), so legacy
syntax is a compile error. `Filter.svelte` and `Output.svelte` are small examples of operations.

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
  `Recipe.edit_operation` stores a plain `snapshot` of the options, which the operation receives as a new prop.
- Outside (the `Recipe` class, panels, modals), create a new options object: see `Recipe._toggle_common_option`.

Operations receive a reactive view of their options (`reactive_options` in `src/lib/state.svelte.ts`), so that
bindings like `bind:value={options.pattern}` don't warn `binding_property_non_reactive`. That view is `$state` owned by
`RecipePanel.svelte`, and Svelte warns `ownership_invalid_mutation` when a component mutates state it received as a
prop that is not bound. Hence:

- every operation declares `options = $bindable()` in `$props()`, and `RecipePanel.svelte` passes
  `bind:options={() => reactive_options(item.options), (options) => Recipe.edit_operation(item.id, index, options)}`;
- a component that receives `options` from an operation and mutates them (e.g., the `@DTDL/+*.svelte` views) also
  declares them `$bindable()`, and the operation passes `bind:options`.

A new operation without `$bindable()` throws `bind_not_bindable` when added to the recipe. `tests/test.Smoke.ts` fails on
both warnings: the smoke test adds every operation, and "Editing options" edits the options of some of them.

### Content of components: snippets and `{@render}`

No component of the project uses `<slot>`. Content is passed as snippets: the children, or `{#snippet name()}`
inside the component tag. `Popover.svelte` takes `value` and `title` as a string or as a snippet.

A snippet declared inside a component tag is in scope for the whole content of that tag, and shadows any variable
with the same name: `InputPanel.svelte` names its `value` prop `input_value` locally, so that the popover content
can be a snippet named `value`.

`slot="..."` is still needed to pass content to third-party legacy components (e.g., `<span slot="title">` for the
sveltestrap `Popover`).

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

### Shared state

`$lib/state.svelte.ts` holds the state shared by components and modules, as `$state` objects: `ui` (state of the
session, e.g. `ui.pause_baking`, `ui.recipe_input`) and `settings` (persisted in the local storage by an effect,
e.g. `settings.server_url`). Read and assign them directly, also from `.ts` modules (`settings.server_url`,
`ui.encode_input = true`); `bind:value={settings.baking_delay}` works.

The recipe is the only store left (`$lib/stores`): it is replaced as a whole by the `Recipe` class, read with `get()`
outside components, and its options are sent to web workers, so it must not be a deep proxy.

### Don't call functions that write state in the template

`{#await load()}` runs `load()` in an effect: if `load()` reads and writes `$state` synchronously, the block
depends on that state and starts over at each write. Start the promise in the script (`const loading = load();`).
This includes state written indirectly: `Recipe.process` writes `ui.errors_at_index` and `ui.processing_index`, and
`{#await process()}` made the `/headless` page process the recipe in an endless loop once they became `$state`.

## Checks

- `tests/test.RunesInterop.ts` covers the behaviors above (in-place edits, header toggles, slot/snippet interop).
- `tests/test.Smoke.ts` adds every operation and fails on uncaught errors.
- Run `npm run check` and `npm run lint` on migrated files.
