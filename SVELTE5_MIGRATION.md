# Migrating components to Svelte 5 runes

The project runs on Svelte 5, but most components still use the legacy syntax (`export let`, `$:`, `on:click`, `<slot>`).
Components are migrated one at a time; legacy and runes components work together.
This file collects the rules learned so far (`Operation.svelte`, `Filter.svelte` and `Output.svelte` are migrated examples).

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

- Inside an operation, mutating its own `options` (bindings, `options.x = ...` followed by `edit()`) is fine.
- Outside (the `Recipe` class, panels, modals), create a new options object: see `Recipe._toggle_common_option`.

Svelte warns `binding_property_non_reactive` in the browser console for these bindings: options are plain objects
from the `recipe` store, not `$state`. The warning is expected until the recipe store is moved to `$state`
(planned with the stores refactoring); at that point, `Recipe.process` must pass `$state.snapshot(...)` of options
to operations, as proxies cannot be sent to web workers.

### Slots: `Operation.svelte` keeps `<slot>` until every operation is migrated

Legacy components pass named content as legacy slots (`slot="output"`), which a runes component can only render with
`<slot name="output" />`; `{@render output()}` would not see them. `<slot>` also renders snippets passed by migrated
operations (Svelte sets `$$slots.output = true` and `<slot>` falls back to the `output` prop), so it serves both.
Mixing `<slot>` and `{@render}` in one component is a compile error. When all operations are migrated, switch
`Operation.svelte` to `{@render children?.()}`, `{@render output?.()}` and `{@render description?.()}`.

The same holds for any component receiving named slots from legacy components (e.g., `Popover.svelte`).

### Passing content to legacy components from runes components

`slot="..."` still works from a runes component and is required when the legacy child has a prop with the same name
as the slot: `Popover.svelte` has both a `value` prop and a `value` slot, so a `{#snippet value()}` would be taken as
the prop and printed as text.

## Checks

- `tests/test.RunesInterop.ts` covers the behaviors above (in-place edits, header toggles, slot/snippet interop).
- `tests/test.Smoke.ts` adds every operation and fails on uncaught errors.
- Run `npm run check` and `npm run lint` on migrated files.
