The **Set Transformation of Extended Rules** operation sets which choices and aggregates clingo rewrites as simple rules before the search, in the ingredients below it.

Extended rules are choice rules, as `{ a; b }.`, and those with cardinality or weight constraints, as `c :- 2 { a; b; d }.` The solver can handle them directly, or transform them. The models do not change, only the time needed to find them.

Without this ingredient, clingo uses `dynamic` for ASP programs. A new ingredient has `all`, that can make a program with large aggregates slower.

§§§§

#### Values

- `all` (default): transform all extended rules to basic rules
- `choice`: transform choice rules, but keep cardinality and weight rules
- `card`: transform cardinality rules, but keep choice and weight rules
- `weight`: transform cardinality and weight rules, but keep choice rules
- `scc`: transform "recursive" cardinality and weight rules
- `integ`: transform cardinality integrity constraints
- `dynamic`: transform "simple" extended rules, but keep more complex ones
- `no`: disabled

#### Notes

- Small aggregates are often faster if they are transformed, as the solver learns more from them. For large ones, the transformation adds many rules: use `dynamic` or `no`.
- It has no effect on **Reify Program**: the reified program always has its `choice` and `sum` rules.
- It applies to the ingredients below that use clingo. A second one replaces the first.
- For a slow program, try **Set Configuration** first: it changes more.
