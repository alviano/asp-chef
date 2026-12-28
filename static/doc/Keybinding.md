The **Keybinding** operation runs the recipe again from this ingredient when a key is pressed, and adds a fact with the key and the time.

The fact is `__key__(KEY, index(INDEX), time(HOURS, MINUTES, SECONDS))`: it is added to each model after the key is pressed, not before. If **Output predicate** is empty, no fact is added.

Keys work when nothing in the page has the focus: press `Escape`, or click an empty place, to leave an editor.

**Attention!** Your keys come before the shortcuts of ASP Chef: a key that has a shortcut loses it.

[Open an example](/example/Keybinding)

§§§§

#### Options

- **Key** (default `K`): the key, as named by the browser: `a`, `7`, `Enter`, `ArrowUp`, a space... Combinations with Ctrl, Alt or Meta are not captured.
- **Case sensitive** (default off): if off, `k` and `K` are the same key.
- **Output predicate** (default `__key__`): the predicate of the fact.
- **Clear**: removes the fact, until the key is pressed again.

#### The fact

```asp
__key__("K",index(1),time(14, 30, 5)).
```
The first argument is a string, the key as written in the ingredient. `index` is the position of the ingredient in the recipe, from 1, to tell different keys apart. `time` is when the key was pressed.

The fact stays in the next runs of the recipe. Another press updates the time: there is only the last one, presses are not counted. The fact is not saved in the link of the recipe.

A program below can react to the key:
```asp
show_solution :- __key__(_, index(1), _).
```

#### When to use it

- To load data again when you want, with **HackMD** or **GitHub** below. Files on GitHub are remembered for 5 minutes: add **Set HTTP Cache Policy** with `no-cache` to have the last version.
- To show something only on request, as the solution of an exercise.

To run the recipe again at regular intervals, use **Timer**.

If two ingredients have the same key, only one of them receives it. If the ingredient is skipped, the key does nothing.
