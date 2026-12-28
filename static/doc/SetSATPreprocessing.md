The **Set SAT Preprocessing** operation sets how much clingo simplifies the ground program before the search, in the ingredients below it.

The models do not change, only the time needed to find them. It can help with large programs whose search is slow; for small programs it makes no difference.

Without this ingredient, the level is that of the configuration: none for ASP programs with the default one. A new ingredient has level `2`.

§§§§

#### Levels

- `1`: variable elimination with subsumption (VE)
- `2` (default): VE with limited blocked clause elimination (BCE)
- `3`: full BCE followed by VE
- `no`: disabled

Variable elimination removes variables that can be replaced by the constraints on the others. Blocked clause elimination removes clauses that do not change whether there is a solution. Higher levels simplify more, and take more time before the search starts.

#### Notes

- It works after grounding: it does not help if the program has too many instances of its rules.
- The configurations `crafty`, `handy`, `jumpy` and `trendy` of **Set Configuration** already use level `2`, with limits. This ingredient wins over them, also with `no`.
- It applies to the ingredients below that use clingo. A second one replaces the first.
