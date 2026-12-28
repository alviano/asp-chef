The **Sort by Predicate or Argument** operation sorts the atoms of each model by their predicate, or by one of their arguments.

**Sort by argument** is the position of the argument, or 0 (the default) for the name of the predicate. Numbers are sorted as numbers, everything else as text. **Descending** reverses the order.

Atoms with the same value keep their order, so two criteria need two ingredients: **the most important one is the last in the recipe**.

[Open an example](/example/SortbyPredicateorArgument)

§§§§

#### Example

To sort players by team, and those of a team from the best:
```asp
score(red,ann,12). score(blue,bob,7). score(red,carl,30). score(blue,dana,21).
```
1. **Sort by argument** 3 with **Descending** (the points);
2. **Sort by argument** 1 (the team, more important).

The output is
```asp
score(blue,dana,21).
score(blue,bob,7).
score(red,carl,30).
score(red,ann,12).
```

#### Details of the order

- Atoms without that argument are the last ones, or the first ones if **Descending**.
- If the argument is a number in some atoms and a text in others, the order is not reliable.
- A string is compared with its quotes: `"b"` comes before `a`.
- With 0, `p/1` and `p/2` are the same predicate, and `-p` is sorted as `p`.

An ingredient that runs clingo (as **Search Models**) can change the order again. In a Mustache query the order is given by `sort` (see **Expand Mustache Queries**), not by this ingredient.
