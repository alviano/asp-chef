The **@config/Register Recipes** operation adds operations to the local storage of the browser.

New operations are given in predicate `__base64__` (it can be changed). Each Base64-encoded atom must provide a name in the first line, a URL in the second line, a space-separated list of predicates (to be remapped) in the third line, and an optional (but strongly suggested) documentation in the remaining lines (Markdown can be used). The **Encode** operation can be used to pack data for a new Recipe operation.

URLs are not rewritten (and will not work if they are not ASP Chef recipes). URLs can be short links: the recipe they lead to is saved in the browser, and its updates are proposed (see below).

The input is forwarded to the next ingredient.

**Important!** Button REGISTER must be clicked. The new operations are available in the **Operations** panel after a refresh or after modifying the filter, also for other recipes.

Note that this operation is intended as a way to configure and customize ASP Chef. **It is strongly suggested to register new operations only on recently loaded pages, so that the list of registered operations is aligned to the local storage of the browser.**

§§§§

This operation allows you to turn an entire ASP-chef recipe into a reusable "Operation" that can be added to other recipes.

#### Packing a Recipe for Registration

To register a recipe, you must provide a specific multi-line string in the `predicate` (default: `__base64__`):
1.  **Line 1**: The name of the new operation.
2.  **Line 2**: The URL of the recipe (must be a valid ASP-chef share link).
3.  **Line 3**: A space-separated list of predicates that should be treated as "output" or remapped.
4.  **Line 4+**: Documentation for the operation.

#### Example

You can use an **Encode** ingredient to prepare this data:
```text
MySubRecipe
https://asp-chef.netlify.app/#recipe=...
result_predicate error_predicate
This operation performs a complex sub-task defined in a separate recipe.
```

#### Updates

A short link can lead to another recipe tomorrow. The recipe is saved in your browser when you register it, and it changes only if you accept.
When ASP Chef starts, it looks for updates of the short links. If there is one, a notice asks what to do:
- **Update**: the new recipe is saved and used, also in the open recipe.
- **Skip this one**: you are asked again only if the recipe changes again.
- **Keep this version**: no more checks. Register the recipe again to have the last version, and the checks.

The saved copy is only in your browser: who opens a link of yours that includes the recipe gets what the short link leads to at that moment. The same holds for short links inside the registered recipe.

#### Usage

Once registered (and after a refresh), your recipe will appear in the operations sidebar with the given prefix (default `user`). When you add it to a recipe, it behaves like any other operation, but internally it executes the linked recipe.

