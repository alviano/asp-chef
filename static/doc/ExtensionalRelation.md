The **Extensional Relation** operation adds a table of facts to each model, written one row per line.

Each line has the arguments of a fact, separated by commas: with **Predicate** `price`, the line `apple, 0.5` gives `price(apple,0.5)`. The default predicate is `__edb__`.

Lines are ASP terms: texts with spaces or a capital letter need double quotes (`"New York"`). Leave no empty lines, also at the end: each of them gives the fact `price`, without arguments.

[Open an example](/example/ExtensionalRelation)

§§§§

#### Example

With **Predicate** `fruit_colour` and the lines
```text
apple, red
banana, yellow
"passion fruit", purple
```
each input model is extended with
```asp
fruit_colour(apple,red).
fruit_colour(banana,yellow).
fruit_colour("passion fruit",purple).
```

#### More facts from a line

A line can have everything that clingo accepts in the arguments of a fact:
- `a, 1..3` gives three facts, with `1`, `2` and `3`;
- `b, (5;6)` gives two facts, with `5` and `6`.

#### Common mistakes

- `Rome, 1` fails with `unsafe variables`: `Rome` is a variable. Write `rome` or `"Rome"`.
- `new york, 1` is a syntax error: write `"new york", 1`.

#### Other operations

- **Parse CSV** reads data that is already in a CSV, with any text in the cells.
- **Search Models** accepts facts of different predicates, together with rules.
