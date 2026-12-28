The **Recipe** operation applies another recipe, given by its URL, as a single ingredient.

The models in input go into the ingredients of that recipe, and its output is the output of this ingredient. The input saved in the URL is ignored. What the ingredients show (charts, tables, forms) is shown here.

If the recipe uses other names for the predicates, add a **Predicate mapping**: `edge` from `flight` renames `flight` to `edge` before the recipe starts.

**Implode** moves the ingredients below into this one; **Explode** copies the ingredients of the recipe below this one, which is then skipped, and **Ungroup** puts them in its place.

[Open an example](/example/Recipe)

§§§§

Use this operation to reuse the same steps in many recipes, or to hide the details of a long recipe.

#### The URL

Paste a link of ASP Chef, long or short; only the part after `#` of a long link matters.
- A **long link** contains the recipe: it never changes.
- A **short link** can lead to a new version of the recipe tomorrow, and your recipe uses it. The recipe is downloaded, and remembered for 5 minutes.

The buttons beside the URL make a short link (everyone can read it, and it needs a GitHub token in the options of ASP Chef) or replace a short link with the long one, copy the link, and open the recipe in a new tab.
With no URL, the input is forwarded (after the renaming).

#### Predicate mapping

Each row is *a predicate used in the recipe* **from** *a predicate in input*. The names have no arity: all the atoms with that name are renamed. There is no mapping for the output: use a **Search Models** below, if needed.

For example, let the recipe be a **Search Models** with
```asp
reach(X) :- start(X).
reach(Y) :- reach(X), edge(X,Y).
```
and a **Select Predicates** for `reach`. With `edge` from `flight`, the input
```asp
start(rome). flight(rome,paris). flight(paris,tokyo). flight(oslo,rome).
```
gives
```asp
reach(rome).
reach(paris).
reach(tokyo).
```

#### Implode, Explode and Ungroup

- **Implode** takes the given number of ingredients below (0, the default, for all of them), removes them from your recipe, and makes them the recipe of this ingredient, which is used again if it was skipped. The previous URL is replaced.
- **Explode** adds a copy of the ingredients of the recipe below this ingredient, to read or change them. This ingredient stays, but it is skipped, so that nothing is applied twice. The ingredients do not have its predicate mapping.
- **Ungroup** puts the ingredients of the recipe in the place of this one, with the same results. Not if there is a predicate mapping. It is also in the menu of the ingredient.

To change an imploded recipe: **Explode**, change the ingredients, **Implode** them again. Or **Ungroup**, and later select them (`Shift+↑`, `Shift+↓`) and click on **Group into a Recipe**.

#### Name, Register and Lock

- **Register** saves the recipe in your browser as a new operation, called `&r/NAME`, to be found among the operations. The names on the left of the mapping become the predicates to be mapped. **@config/Register Recipes** does the same for many recipes, and with a documentation.
- **Lock recipe** hides name, URL, **Implode**, **Explode** and **Ungroup**. Only the predicates in input of the mapping can be changed, until you click **Edit recipe**.

#### Errors

An error in the nested recipe is an error of this ingredient. An address without `#` gives `invalid URL, must contain #`.
