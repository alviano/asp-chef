The **@config/Register Recipes** operation saves recipes in your browser as new operations, for all your recipes.

Each atom of **Predicate** (`__base64__` by default) is a recipe, as a Base64-encoded text (use **Encode**):
```text
NAME
URL of the recipe
predicates to be mapped, separated by spaces
documentation, in Markdown, on one or more lines
```
The operation is called `&r/PREFIX/NAME`.

**Important!** Nothing is registered until you click **Register**. The new operations are in the list of operations when you reload the page or write in its filter.

The input is forwarded as it is.

§§§§

#### The text

- **Name** and **URL** are needed. The URL is a link of ASP Chef, long or short.
- The third line has the names of the predicates of the recipe that the user may want to take from others, usually those in its input. They become the rows of the **Predicate mapping**. The line can be empty.
- The documentation is optional, but suggested.

For example, for a recipe that computes `reach/1` from `start/1` and `edge/2`:
```text
Reachable nodes
https://asp-chef.alviano.net/s/...
start edge
The **Reachable nodes** operation computes the nodes `reach/1` that can be reached from `start/1` in the graph `edge/2`.
```

With the default prefix, this is the operation `&r/user/Reachable nodes`. The prefix cannot be empty.

#### Use

When you add the operation, your recipe has a locked **Recipe** ingredient with that URL. For this reason the links of your recipes work also for people who did not register the operation.
To register a single recipe, the button **Register** of the **Recipe** ingredient is faster.

#### Updates

A short link can lead to another recipe tomorrow. The recipe is saved in your browser when you register it, and it changes only if you accept.
When ASP Chef starts, it looks for updates of the short links. If there is one, a notice asks what to do:
- **Update**: the new recipe is saved and used, also in the open recipe.
- **Skip this one**: you are asked again only if the recipe changes again.
- **Keep this version**: no more checks. Register the recipe again to have the last version, and the checks.

The saved copy is only in your browser: who opens a link of yours that includes the recipe gets what the short link leads to at that moment. The same holds for short links inside the registered recipe.

If you use ASP Chef in several tabs, reload the page before you register: an old page has an old list of the registered operations.

To remove operations, use **@config/Unregister Recipes**.
