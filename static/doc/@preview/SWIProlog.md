The **SWI Prolog** operation runs a Prolog program on the atoms of each model, and adds the answers to a query as `__answer__` atoms.

Write the program and the query in two **Encode** ingredients above, with predicates `__program__` and `__query__`. The atoms of the model are facts of the program. The input is kept in the output.

There is one atom for each answer, with the values of the variables of the query **in alphabetical order**, not in the order of the query: `trip(rome, X, Minutes)` gives `__answer__(Minutes,X)`. Variables that start with `_` are left out. A query without variables gives `__answer__` if it is true.

A query with infinitely many answers needs a limit: **Answers to find**.

[Open an example](/example/@preview/SWIProlog)

§§§§

Prolog is good for lists, recursive terms, texts with a grammar, and programs that calculate step by step. For choices and constraints, ASP is usually simpler.

#### Input and output

With the input
```asp
parent(orazio,claudio). parent(claudio,marco).
```
the program
```prolog
grandparent(X, Y) :- parent(X, Z), parent(Z, Y).
```
and the query
```prolog
grandparent(Who, Child).
```
the atom `__answer__(marco,orazio).` is added: `Child` comes before `Who`.

#### Values

| Prolog | In the answer |
|---|---|
| `rome` | `rome` |
| `"Rome"`, `'New York'` | `"Rome"`, `"New York"` |
| `f(a,1)` | `f(a,1)` |
| `[1,2]`, `[1]`, `[]` | `(1,2)`, `(1,)`, `()` |
| `a-1` and other terms with operators | `"a-1"` |
| `7/2.0`, `6/2.0` (after `is`) | `3.5`, `3.0` |

An answer found twice is one atom. A variable without a value is an error: call it `_X` to leave it out, or give it a value (`label/1`, for constraints).

#### The query

There is one query: join its parts with a comma (and) or a semicolon (or). The dot at the end can be missing. If there are two **SWI Prolog** ingredients in a recipe, give other predicates to the second one: the atoms of the first are still in the model.

#### The facts

The atoms of the model are added at the end of the program, and a predicate can be in both.
- Names that start with `_`, or have a `'`, need quotes in Prolog: `'__base64__'(X)`.
- `p((1,2))` matches `p((X,Y))`. For Prolog, `(1,(2,3))` and `(1,2,3)` are the same. Tuples with one element or none are lists: `(1,)` is `[1]`, and `()` is `[]`.
- Atoms with a predicate of Prolog itself, as `number/1`, `atom/1` or `length/2`, are ignored: give them another name.

The libraries of SWI-Prolog are available: `:- use_module(library(clpfd)).` for constraints on integers, `library(dcg/basics)` to read texts with a grammar.

#### Mustache queries

The program and the query can have Mustache queries, that are replaced with data of the model. With `n(3).` in the model, `p({{= X : n(X) }}).` is `p(3).` **Expand queries again** (default off) is for queries that give other queries.

#### Options

- **Answers to find** (default `0`, all of them): for each model.
- **Program predicate** (default `__program__`), **Query predicate** (default `__query__`) and **Output predicate** (default `__answer__`).
- **Expand queries again** (default off): see above.

#### Errors

- A mistake in the program or in the query is an error, with its line.
- `Unknown procedure: q/1`: there is no rule and no fact for `q`. If the model may have no such atoms, add `:- dynamic(q/1).` to the program.
- `TIMEOUT 5 seconds`: the program is too slow, or has no end. **Set Timeout** changes the limit.

What the program prints goes to the console of the browser. Each model is answered on its own: nothing is left from the models before it.

#### Recipes of version 1

In version 1 of ASP Chef, constants were strings, floats were `real("3.5")`, and mistakes in the program were ignored.
