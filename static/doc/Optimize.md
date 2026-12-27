The **Optimize** operation replaces each model in input with a sequence of optimal models.

Each model in input is used as the input of a program given in the recipe, either as facts (the defaults) or as constraints. An optimization function is expected to be specified by means of weak constraints. Costs are mapped to the predicate `__costs__` (as a tuple).

A unary predicate is decoded as part of the program (default `__base64__/1`); the encoded atom is not part of the program, unless **Keep encoded content** is enabled.

In addition to the rules of the program, the number of models can be specified (0 for unbounded). An error can be raised if the specified number of models is not produced (if 0, the program is expected to be incoherent).

§§§§

This operation is used to find "best" models based on cost functions defined via **Weak Constraints**.

#### Weak Constraints and Optimization

ASP programs use weak constraints to express preferences. A weak constraint has the form:
```asp
:~ target_literal. [weight@level, terms]
```
A weak constraint is violated (and its weight paid) when its body is true. The solver attempts to minimize the sum of weights of violated weak constraints, prioritizing higher levels first.

#### Tracking Costs

The **Optimize** ingredient automatically calculates the cost associated with each level of optimization and adds it to the resulting model using the `__costs__` predicate (default name, option **Predicate for the cost**).
The costs are a single tuple argument, from the highest level to the lowest:
```asp
__costs__((Highest_Level_Weight, ..., Lowest_Level_Weight)).
```
With a single level, the atom is `__costs__((W,))`.
This is extremely useful for verifying that your optimization is working as intended or for displaying the "value" of a solution in a **Table** or **Markdown** component.

#### Options

- **Best models to find** (default `1`): the number of optimal models to compute for each input model (`0` for all optimal models).
- **Error if the number differs** (default on): report an error if the number of optimal models is not the expected one.
- **Input as constraints** (default off): the input atoms are added as constraints of the form `:- not atom.` instead of facts.
- **Decode predicate** (default `__base64__`) and **Keep encoded content** (default off): see above.

#### Only Optimal Models

The solver runs in `--opt-mode=optN`: models found while improving the cost are discarded, and only optimal models are kept in the output.

#### Using with Optimization Strategy

For complex problems, you can use the **Set Optimization Strategy** ingredient before **Optimize** to choose different solver algorithms (like branch-and-bound or unsatisfiable core analysis) to speed up the process.

