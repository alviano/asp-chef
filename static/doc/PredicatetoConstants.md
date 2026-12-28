The **Predicate to Constants** operation turns atoms such as `__const__(n,10)` into directives such as `#const n = 10.` for the programs below.

Use it when a program has a constant whose value depends on the data: a rule in a **Search Models** above calculates it, e.g. `__const__(n,N) :- N = #count{X : guest(X)}.`

The directives are encoded in an atom `__base64__`, that **Search Models**, **Optimize** and similar operations add to their program. The atoms `__const__` are removed, unless **Echo** is on.

The program below must not have its own `#const n = 5.`: two definitions of a constant are an error.

[Open an example](/example/PredicatetoConstants)

§§§§

#### Input and output

With input `__const__(n,3).`, this ingredient and a **Search Models** with the rule
```asp
row(1..n).
```
give
```asp
row(1). row(2). row(3).
```

- The first argument is the name: a constant, as `n`, not a string.
- The second one is the value: a number, also decimal, a string or a term.
- Atoms with another number of arguments are not changed.

#### Options

- **Constants Predicate** (default `__const__`).
- **Output Predicate** (default `__base64__`): the predicate of the encoded directives. If you change it, change also the **Decode predicate** of the ingredients below.
- **Echo** (default off): keep the atoms `__const__`.

#### Common mistakes

- `redefinition of constant`: the program below has a `#const` for the same name, or two atoms give a value to it. Remove one of them.
- A constant is replaced everywhere, also in the facts of the model: with `n` equal to 3, the atom `p(n)` becomes `p(3)`. For the same reason, with **Echo** on `__const__(n,3)` becomes `__const__(3,3)`. Choose names that the data do not use.
- The constants are for the next **Search Models** only: it removes the encoded atom, unless it has **Keep encoded content** on.

A constant is not always needed: with `size(3).` in the model, write `row(1..N) :- size(N).`
