The **Keybinding** operation adds a user-defined keybinding.

Keybindings are captured when no element has the focus (press `Escape` to release the focus). An atom of the form `__key__(KEY, index(INDEX), time(HOUR,MINUTES,SECONDS))` is added to each model in input (if predicate `__key__` is given).

The cache is invalidated when the keybinding is pressed. It can be used to implement _regular polling_ to external servers (e.g., if followed by **HackMD**).

**Attention!** User-defined keybindings have priority over UI keybindings. Duplicated user-defined keybindings can result in unexpected behavior.

§§§§

This operation enables interactive recipes that respond to specific keyboard inputs, allowing you to trigger logic or invalidate-cache manually.

#### Keyboard Interaction

To use a keybinding, ensure the browser focus is not inside an input field or code editor.
- **Key**: Any valid keyboard key string (e.g., `a`, `Enter`, `ArrowUp`); the default is `K`.
- **Case sensitive**: If off (the default), `k` and `K` are the same key.
- **Output predicate**: The predicate of the injected fact (default `__key__`); if empty, no fact is injected.
- **Clear**: Removes the injected fact (until the key is pressed again).

#### The `__key__` Fact

When the specified key is pressed, a fact is injected into each model:
```asp
__key__("a", index(5), time(14, 30, 5)).
```
The first argument is the key as written in the ingredient, `index` is the position of the **Keybinding** ingredient in the recipe (starting from 1), so that different keybindings can be told apart, and `time` records when the key was pressed (hours, minutes, seconds).
The fact is injected in every subsequent execution of the recipe, until the key is pressed again (which updates the time) or **Clear** is clicked.

#### Cache Invalidation

One of the most powerful features of **Keybinding** is that it forces a re-computation of all subsequent ingredients. This makes it perfect for:
- Refreshing data from a remote source (GitHub/HackMD) on demand.
- Stepping through iterations of a logic-based simulation.
- Advancing a "slideshow" or multi-step visualization.

