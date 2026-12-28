The **Wrap** operation puts each atom of a model inside another predicate: `person(ann)` becomes `__atom__(person(ann))`.

In this way rules can use atoms of any predicate as values, e.g., `2 {chosen(A) : __atom__(A)} 2.` chooses two of them. **Unwrap** takes the atoms out again.

The name `__atom__` can be changed. Models with negated atoms, as `-p(1)`, are not supported: they stop the recipe with an error.

[Open an example](/example/Wrap)

§§§§

#### Example

The model
```asp
starter(soup). main(fish). main(pizza).
```
becomes
```asp
__atom__(starter(soup)).
__atom__(main(fish)).
__atom__(main(pizza)).
```
and a **Search Models** can reason on it:
```asp
atoms(N) :- N = #count{A : __atom__(A)}.
dish(D) :- __atom__(main(D)).
```

#### When to use it

- To count, compare or choose atoms without writing a rule for each predicate.
- To keep the atoms of two parts of a recipe apart, with different names (`before`, `after`), and compare them: `new(A) :- after(A), not before(A).`
- To make atoms from terms: after a **Show** with `#show X : p(X).`, the number `1` becomes `__atom__(1)`, which the next ingredients accept.

#### Other operations

- **Index** also numbers the atoms.
- **Merge** also puts all the models in one.
