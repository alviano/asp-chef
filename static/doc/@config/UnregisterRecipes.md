The **@config/Unregister Recipes** operation removes from your browser the operations that you registered with **@config/Register Recipes** (or with the button **Register** of a **Recipe** ingredient).

It shows the list of these operations, called `&r/...`, each with a button **Unregister**. **Unregister all** removes all those in the list, after a question; with **Filter** the list has only some of them.

The list of operations beside the recipe is updated when you reload the page or write in its filter.

The input is forwarded as it is, and no operation is removed when the recipe runs: you must click a button.

§§§§

#### What happens to your recipes

Recipes that use the operation still work: they have a **Recipe** ingredient with the URL of the recipe. If the URL is a short link, they now use what the link leads to, and not the copy that was saved in your browser.

#### Before you click

- **Unregister** has no question and no undo: to have the operation again, register it again.
- The filter is a regular expression, as in the list of operations. Read the list before **Unregister all**.
- If you use ASP Chef in several tabs, reload the page first: an old page has an old list of the registered operations.
