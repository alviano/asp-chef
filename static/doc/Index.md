The **Index** operation numbers the atoms of each model: each atom becomes `__index__(NUMBER, ATOM)`.

Numbers start from 1 in each model, and follow the order of the atoms in the model. That order has no meaning in an answer set: sort the atoms first, e.g., with **Sort Canonical**, if the numbers matter.

The original atoms are not in the output. The name `__index__` can be changed (**Predicate**).

[Open an example](/example/Index)

§§§§

#### Example

The model
```asp
runner(ann). runner(bob). runner(eve).
```
becomes
```asp
__index__(1,runner(ann)).
__index__(2,runner(bob)).
__index__(3,runner(eve)).
```

A **Search Models** after it can use the numbers, and take the atoms back:
```asp
bib(Runner,N) :- __index__(N, runner(Runner)).
next(A,B) :- __index__(N,A), __index__(N+1,B).
runner(X) :- __index__(_, runner(X)).
```

#### Other operations

- **Wrap** does the same without numbers.
- **Merge** numbers the models, not their atoms.
- **Sort by Predicate or Argument** chooses the order of the numbers, if placed before.
