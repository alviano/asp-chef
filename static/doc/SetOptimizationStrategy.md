The **Set Optimization Strategy** operation chooses the algorithm that clingo uses to find the best models, in the ingredients below it.

The best cost does not change, only the time to find it: use it when **Optimize** is slow or ends with a `TIMEOUT`. There are two families: `bb` starts from a model and looks for better ones; `usc` starts from the lowest cost and raises it until there is a model.

Without this ingredient, clingo uses `bb,lin`. A new ingredient has `usc,k`: often faster with many weak constraints, but not always. Try both.

§§§§

#### Algorithms

Model-guided:
- `bb,lin`: each new model must be better than the last one
- `bb,hier`: one level of priority after the other, from the highest
- `bb,inc`: as `hier`, with steps that grow exponentially
- `bb,dec`: as `hier`, with steps that shrink exponentially

Core-guided (they look for groups of weak constraints that cannot be all satisfied, the _cores_):
- `usc,oll`: the algorithm of the solver unclasp
- `usc,one`: one cardinality constraint for each core
- `usc,k` (default): cardinality constraints of bounded size
- `usc,pmres`: clauses of size 3

#### Options of the `usc` algorithms

- **k size** (default `0`, dynamic; only for `usc,k`): the bound for the size of the constraints.
- **Shrinking** (default `rgs`): how to make a core smaller before using it. `lin`: forward linear search; `inv`: inverse linear search; `bin`: binary search; `rgs`: repeated geometric sequence; `exp`: exponential search; `min`: linear search for a core that is minimal.
- **Limit conflicts** (default `0`, no limit): an exponent. With `10`, each attempt to shrink a core stops after 2^10 = 1024 conflicts.
- **Disjoint cores** (default on): first find cores that have nothing in common.
- **Succinct** (default off): leave out redundant constraints, that break symmetries.
- **Stratify** (default on): consider the largest weights first. It helps when the weights are different.

#### Which one to try

- Many weak constraints, and a best cost close to the lowest possible: `usc`.
- Few weak constraints, or a best cost far from the lowest: `bb`.
- Many levels of priority: `bb,hier`.

If the time ends, there is no model, also if some were found: see **Set Timeout** to increase the limit.
