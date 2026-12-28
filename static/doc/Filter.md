The **Filter** operation keeps the atoms that match a regular expression, and drops all the others.

The pattern is searched in the whole text of each atom, with its arguments and without the final `.`; upper and lower case are the same. For example, `^p` keeps the atoms that begin with `p` (or `P`), and `red` those with `red` anywhere, as `colour(red)` and `is_hundred(1)`.

An empty pattern keeps everything. Models are kept also if they become empty.

[Open an example](/example/Filter)

§§§§

#### Patterns

The syntax is the one of the regular expressions of JavaScript.

| Pattern | Atoms that are kept |
|---|---|
| `^edge\(` | those of the predicate `edge` (and not of `edges`) |
| `\b(red\|blue)\b` | those with the word `red` or `blue` |
| `^(?!__)` | those that do not begin with two underscores (it removes `__base64__("...")` and similar atoms) |
| `^[^(]*$` | those without arguments |
| `,3\)$` | those whose last argument is `3` |

Write arguments as the app prints them, without spaces after the commas: `edge(1,2)`, not `edge(1, 2)`.

#### Example

With the input
```asp
book("The Hobbit","J.R.R. Tolkien"). book("Dune","Frank Herbert"). author("J.R.R. Tolkien").
```
the pattern `^book.*tolkien` gives
```asp
book("The Hobbit","J.R.R. Tolkien").
```

A pattern that is not valid, as `(`, stops the recipe with the error `Invalid regular expression`.

#### Other operations

- **Select Predicates** needs no pattern: predicates are chosen in a list.
- **Show** compares values (`Y >= 18`), which a regular expression cannot do.
- **Regex Substitution** changes an encoded text, not the atoms.
