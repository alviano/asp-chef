The **Set Optimization Strategy** operation sets the optimization strategy of clingo.

Model-guided (`bb,lin`, `bb,hier`, `bb,inc`, `bb,dec`) and core-guided (`usc,oll`, `usc,one`, `usc,k`, `usc,pmres`) algorithms are available (default: `usc,k`).

Algorithm `k` comes with a parameter for setting the size of the cardinality constraints added by the unsatisfiable core analysis. Value `0` (the default) means _dynamic_.

The following options apply only to core-guided (`usc`) algorithms.

Cores can be shrunk with one of the following algorithms: `lin` (forward linear search unsat), `inv` (inverse linear search not unsat), `bin` (binary search), `rgs` (repeated geometric sequence until unsat; the default), `exp` (exponential search until unsat), `min` (linear search for subset minimal core).
The number of conflicts in the shrinking can be limited (value `0`, the default, for no limit).

Additional options:
- `disjoint`: Disjoint-core preprocessing (default: on)
- `succinct`: No redundant (symmetry) constraints (default: off)
- `stratify`: Stratification heuristic for handling weights (default: on)

§§§§

This operation allows for advanced tuning of Clingo's optimization engine, which is utilized during **Optimize** operations.

#### Heuristics

- **Disjoint cores**: Can improve performance by identifying independent sub-problems within the optimization objective.
- **Succinct**: Reduces the number of constraints generated during optimization, which can lead to faster solving times in some cases.
- **Stratify**: Highly recommended for problems with many different weight levels in weak constraints. It helps the solver focus on high-priority objectives first.

#### Effect on Recipe

This configuration globally changes the solver flags used by all subsequent **Optimize** ingredients in your recipe.

