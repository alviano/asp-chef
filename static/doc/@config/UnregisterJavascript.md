The **@config/Unregister Javascript** operation removes from your browser the operations that you registered with **@config/Register Javascript**.

It shows the list of these operations, called `&js-...`, each with a button **Unregister**. **Unregister all** removes all those in the list, after a question; with **Filter** the list has only some of them.

The list of operations beside the recipe is updated when you reload the page or write in its filter.

The input is forwarded as it is, and no operation is removed when the recipe runs: you must click a button.

§§§§

#### What happens to your recipes

The operation is removed for all the recipes opened in this browser. Recipes that use it stop at its ingredient with the error `Unknown operation`, until you register it again (with the same prefix and name).

#### Before you click

- **Unregister** has no question and no undo: to have the operation again, register it again.
- The filter is a regular expression, as in the list of operations. Read the list before **Unregister all**.
- If you use ASP Chef in several tabs, reload the page first: an old page has an old list of the registered operations.
