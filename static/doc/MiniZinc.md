The **MiniZinc** operation solves a MiniZinc model with the data of each input model, and gives a model for each solution.

The data are atoms `__input__`: one gives the name and the kind of a variable, the others its values, as `__input__(n, value). __input__(n, 10).` The solutions are atoms `__output__` in the same format, as `__output__("x", value). __output__("x", 4).` The other atoms of the model are kept.

With `solve maximize` or `minimize`, the solution is the best one. If there is no solution, the model is removed, without an error.

[Open an example](/example/MiniZinc)

§§§§

#### Data for MiniZinc

The name of a variable is a constant (`n`) or a string (`"n"`: needed for names that start with a capital letter). Its kind is `value`, `array`, `array2d` or `set`.

A number, for `int: n;`
```asp
__input__(n, value).
__input__(n, 10).
```
An array (index, value), for `array[1..2] of int: a;`
```asp
__input__(a, array).
__input__(a, 1, 5).
__input__(a, 2, 12).
```
A two-dimensional array (row, column, value), for `array[1..1, 1..2] of int: t;`
```asp
__input__(t, array2d).
__input__(t, 1, 1, 5).
__input__(t, 1, 2, 7).
```
A set (an element, or an interval from-to), for `set of int: s;`
```asp
__input__(s, set).
__input__(s, 3).
__input__(s, 5, 8).
```

- Values are numbers, also decimals (`1.5`): not strings, booleans or elements of an `enum`. MiniZinc has about 15 digits: more are rounded.
- Indices start from 1, and every element of an array needs its value.
- Each parameter of the model needs a value, in the model or in the input. Data for a variable that is not in the model are ignored.

Usually a **Search Models** ingredient above writes these atoms. For the edges of a graph, which need an index:
```asp
__input__(n, value).    __input__(n, N) :- N = #count{X : node(X)}.
__input__(m, value).    __input__(m, M) :- M = #count{U,V : edge(U,V)}.
index(I,U,V) :- edge(U,V), I = #count{U1,V1 : edge(U1,V1), (U1,V1) <= (U,V)}.
__input__(u, array).    __input__(u, I, U) :- index(I,U,_).
__input__(v, array).    __input__(v, I, V) :- index(I,_,V).
```
with the MiniZinc model
```
int: n; int: m;
array[1..m] of int: u;
array[1..m] of int: v;
array[1..n] of var 1..3: color;
constraint forall(i in 1..m) (color[u[i]] != color[v[i]]);
solve satisfy;
```

#### The solutions

The names are always strings:
```asp
__output__("color", array).
__output__("color", 1, 3).
__output__("color", 2, 2).
```
- A set can have intervals: `{1,2,3,7}` is `__output__("s", 1, 3). __output__("s", 7).` To have all its elements: `in(I..J) :- __output__("s", I, J).` and `in(I) :- __output__("s", I), I != set.`
- Values of `float` variables are decimals, also `3.0`. Booleans are `true` and `false`.
- Indices start from 1, also if those of the array do not.
- Variables defined by an expression, as `var int: total = x + y;`, are not given. Write `var int: total; constraint total = x + y;` instead.
- `output` items are ignored.
- An element of an `enum` is a string: `__output__("x", "R")`. An optional variable that is absent has no value: only `__output__("x", value)`.
- Arrays with more than two dimensions are not supported in the output.

#### The best solution

With `solve maximize` or `solve minimize`, MiniZinc finds solutions that are better and better. **Solutions to find** counts from the last one: `1` gives only the best, `3` the last three found (the best is the last), `0` all of them.

The search goes on until the best solution is proved. If the time ends before, there is no solution, but an error: raise the limit with **Set Timeout**.

For a problem that is easy to write in ASP, **Optimize** gives the best models directly.

#### Options

- **Solutions to find** (default `1`): for each input model; `0` for all of them. With an objective, see above.
- **Input predicate** (default `__input__`) and **Output predicate** (default `__output__`).
- **Decode predicate** (default `__base64__`): the content of its atoms is added to the MiniZinc model.
- **Keep the input** (default off): keep the `__input__` and the encoded atoms in the output.

The solver is Gecode. In the browser, MiniZinc is loaded from the network the first time. The time limit is 5 seconds, changed by **Set Timeout**.

#### Recipes of version 1

In version 1 of ASP Chef, decimals were `float("1.5")` or `real("1.5")`. They are accepted in the input, but the output has `1.5`.
