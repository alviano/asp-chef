The **Merge** operation joins all the models in a single one, where each atom has the number of its model.

The first model gives `__model__(1)` and `__model__(1, ATOM)` for each of its atoms, the second one `__model__(2)`, and so on. The name `__model__` can be changed.

Use it to compare solutions with rules, which see one model at a time: put a **Search Models** after it. **Split** gives the models back.

[Open an example](/example/Merge)

§§§§

#### Example

The two models
```asp
take(rope). take(tent).
§
take(rope).
```
become
```asp
__model__(1).
__model__(1,take(rope)).
__model__(1,take(tent)).
__model__(2).
__model__(2,take(rope)).
```

#### Rules for merged models

```asp
% in all the models
always(A) :- __model__(_,A), #count{S : __model__(S), not __model__(S,A)} = 0.
% in how many models
used(A,N) :- __model__(_,A), N = #count{S : __model__(S,A)}.
% different in models 1 and 2
only_first(A) :- __model__(1,A), not __model__(2,A).
```

`__model__(N)` is there also for empty models, so that they can be counted. If there are no models in input, the output is an empty model.

#### Other operations

- **Input Union** and **Input Intersection** give the atoms of some model, or of all of them, without numbers.
- **Union** and **Intersection** compute the same for a program, without all its models.
