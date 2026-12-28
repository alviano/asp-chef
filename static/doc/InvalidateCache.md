The **Invalidate Cache** operation forces the ingredients below it to be computed at every run of the recipe.

Usually ASP Chef keeps the output of an ingredient, and uses it again until something changes in the ingredient or above it. This is not what you want if the result also depends on something else: a page on the web, the current time, random numbers.

The input is forwarded as it is.

§§§§

#### Where to put it

All the ingredients below are computed again, not only the next one: put it as low as possible, just above the ingredient that needs it.

It does not start a run: the recipe runs when you change the input or an ingredient. To run it at intervals use **Timer**, to run it with a key use **Keybinding**; they already compute again what is below them.

#### Examples

- **HackMD** or **npm** below: the page is requested at each run.
- **Javascript** below, with code that uses `Math.random()` or the current time.
- **@LLMs/Chat Completion** below, to have a new answer at each run. Each answer can have a cost.

#### What it does not do

It does not change how files are downloaded: the browser can still give a copy from its own cache, and files on GitHub are remembered for 5 minutes. To have the last version, add **Set HTTP Cache Policy** with `no-cache`.
