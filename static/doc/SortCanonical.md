The **Sort Canonical** operation sorts the atoms of each model by their text.

The order of atoms has no meaning in ASP, but some operations compare models as lists: put this ingredient before **Unique**, **Unique Consecutive** and **Sort Models Canonically**, so that models with the same atoms are equal.

The order is that of texts, not of numbers: `p(10)` comes before `p(2)`. To sort by number, use **Sort by Predicate or Argument**.

§§§§

#### Example

The model
```asp
p(10). p(2). b. a. -c.
```
becomes
```asp
-c.
a.
b.
p(10).
p(2).
```

The order of the models does not change: to sort the models, use **Sort Models Canonically**.

An ingredient that runs clingo (as **Search Models**) can change the order again: sort as the last step before the ingredient that needs it.
