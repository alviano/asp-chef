The **Project Argument** operation removes the argument at the given position from every atom.

With **Index** 1 (the default), `visit(monday,ann)` becomes `visit(ann)`. Atoms with fewer arguments are not changed. Atoms that become equal are merged.

It applies to all the predicates of the model: to change only some of them, write a rule in **Show** or **Search Models**.

[Open an example](/example/ProjectArgument)

§§§§

#### Example

With the input
```asp
visit(monday,ann). visit(tuesday,ann). visit(friday,bob). closed(sunday). holiday.
```
and **Index** 1, the output is
```asp
visit(ann).
visit(bob).
closed.
holiday.
```
Note that `closed(sunday)`, whose only argument is removed, becomes `closed`.

#### When to use it

- Before **Unique** or **Input Intersection**, to compare models without identifiers or times.
- Before a table, to hide a column.

To remove more arguments, use more ingredients: after the first one, the next arguments move to the left.

#### Limits

The minus of negated atoms is lost (`-p(1,2)` becomes `p(2)`), and tuples given by `#show (X,Y) : ...` are not supported.
