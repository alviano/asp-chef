The **MiniZinc** operation replaces each interpretation in input with a sequence of interpretations.

Each interpretation in input is used as the input of a MiniZinc model given in the recipe.

The `__input__` predicate is passed to MiniZinc. In each atom, the first argument is the name of the variable (a string, e.g. `"n"`, or a constant, e.g. `n`). For each variable, one atom is expected to provide the type (one of `value`, `array`, `array2d`, and `set`). For a variable of type `value`, its value is provided by another atom. For a variable of type `array`, its values are provided by other atoms (each one giving index and value). For a variable of type `array2d`, its values are provided by other atoms (each one giving indices and value). For a variable of type `set`, its values are provided by other atoms (each one giving either an element, or an interval).

A unary predicate is decoded as part of the MiniZinc model (default `__base64__/1`).

The output is mapped to predicate `__output__`, with the same format used by `__input__`.

The number of solutions can be specified (0 for unbounded).

§§§§

This operation allows you to solve Constraint Satisfaction Problems (CSP) using **MiniZinc** directly from your ASP models.

#### How it works

The operation acts as a bridge between the ASP world and the MiniZinc solver (running in the browser).
1. It translates the facts in your input model (using the `__input__` format) into a MiniZinc data file.
2. It combines this data with the MiniZinc model provided in the editor.
3. It runs the solver and converts the resulting solutions back into ASP facts (using the `__output__` format).

#### The Input Format

Each variable is declared by one atom giving its name and type (`value`, `array`, `array2d` or `set`); other atoms give its values. The name is a string (`"n"`) or a constant (`n`).

To pass a variable `n` with value `10`:
```asp
__input__("n", value).
__input__("n", 10).
```

To pass an array `a` with values `[5, 12]` (indices start at 1):
```asp
__input__("a", array).
__input__("a", 1, 5).
__input__("a", 2, 12).
```

To pass a two-dimensional array `t` (row, column, value):
```asp
__input__("t", array2d).
__input__("t", 1, 1, 5).
__input__("t", 1, 2, 7).
```

To pass a set `s` (an element, or an interval from-to):
```asp
__input__("s", set).
__input__("s", 3).
__input__("s", 5, 8).
```

Numbers are passed as they are, also decimals (`1.5`; `float("1.5")` and `real("1.5")`, of version 1 of ASP Chef, are accepted). MiniZinc has about 15 digits: more are rounded. Every variable passed in input must be declared in the model (e.g. `int: n;`, `array[1..m] of int: a;`), and every parameter of the model must be given a value in the model or in input.

For example, the input of a graph coloring model may be computed by the rules of a **Search Models** ingredient:
```asp
__input__("colors", value).  __input__("colors", C) :- colors(C).
__input__("n", value).       __input__("n", N) :- N = #count{X : node(X)}.
__input__("m", value).       __input__("m", M) :- M = #count{U,V : edge(U,V)}.
indexed_edge(I,U,V) :- edge(U,V), I = #count{U1,V1 : edge(U1,V1), (U1,V1) <= (U,V)}.
__input__("u", array).       __input__("u", I, U) :- indexed_edge(I,U,_).
__input__("v", array).       __input__("v", I, V) :- indexed_edge(I,_,V).
```
with the model
```
int: colors; int: n; int: m;
array[1..m] of int: u;
array[1..m] of int: v;
array[1..n] of var 1..colors: node_color;
constraint forall(i in 1..m) (node_color[u[i]] != node_color[v[i]]);
solve satisfy;
```

#### The Output Format

Each solution gives a model with the values of the variables of the model, in the same format (the names are strings):
```asp
__output__("node_color", array).
__output__("node_color", 1, 3).
__output__("node_color", 2, 2).
```
The values of `float` variables are decimals with up to 15 digits, also if they are integers: `3.0`. (In version 1 of ASP Chef they were `float("1.5")`, and `3`.) The `output` items of the model are not used: the values are taken from the solution.

The atoms of the input model are kept in each solution, except the `__input__` atoms and the decoded MiniZinc code (both kept if **Keep the input** is on). You can then use subsequent **Search Models** or **Table** ingredients to process or visualize these results.

#### Options

- **Input predicate** and **Output predicate**: the names of `__input__` and `__output__`.
- **Decode predicate**: the predicate whose atoms (Base64-encoded) are added to the MiniZinc model (default `__base64__`).
- **Solutions to find**: how many solutions to search for (default 1; 0 for all).
- **Keep the input**: keep the input data in the output.

The solver is Gecode, running in the browser (MiniZinc is loaded from a CDN the first time the operation runs). The time limit is the one of **Set Timeout** (5 seconds without it).

#### Use Case: Hybrid Solving

Use **MiniZinc** when you have sub-problems that are more easily expressed as a CSP (like complex scheduling or numerical constraints) while using ASP for the overall symbolic reasoning.

