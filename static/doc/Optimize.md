The **Optimize** operation replaces each input model with the best stable models of an ASP program that uses it.

The program is made of the rules in the editor, the atoms of the model as facts, and the content of the encoded atoms (`__base64__`). What is best is said by weak constraints, `#minimize` or `#maximize`.

Each model has its cost in one more atom: `__costs__((7,))` with one level of priority, `__costs__((1,3))` with two (the highest first).

By default it finds one best model. For all of them, set **Best models to find** to `0` and turn off **Error if the number differs** (`raises: false`).

[Open an example](/example/Optimize)

§§§§

#### Weak constraints

```asp
:~ body. [weight@level, terms]
```
The weight is paid when the body is true, once for each different tuple of terms. The solver makes the total as small as possible, starting from the highest level (without `@level`, it is `0`).

A common mistake is to forget the terms: with `:~ does(P,J), time(P,J,T). [T]`, two jobs of 3 minutes are paid once. Write `[T, P]`.

#### Input and output

The rules
```asp
1 { a; b } 1.
:~ a. [1@2]
:~ b. [2@2]
:~ a. [3@1]
```
give
```asp
a.
__costs__((1,3)).
```
as level 2 matters more than level 1.

- Weights can be decimals: the cost can be `__costs__((1.5,))`.
- With `#maximize`, the weights are counted as negative: a cost of `-3` is a value of `3`.
- Without weak constraints there is no cost: all the models are equally good, and there is no `__costs__` atom.

- `&minimize{ x; 2*y@3 }` and `&maximize{ ... }` are for the integer variables of **Search Models** (see "Sums of integer variables" there), and can be used with weak constraints. If the variables have many values, the weights of the weak constraints must be integers.
- `&minimize{ end }` is also for a variable of `&diff` (see "Times and differences" there), with decimals too: only one variable, and no weak constraints.
- For the variables of clingo-lpx (see "Sums of rational numbers" there) they can have many variables, and no weak constraints. The cost is a number, rounded if it is not exact.

To use the cost in the rules of a **Search Models** below: `total(C) :- __costs__((C,)).`

#### Options

- **Best models to find** (default `1`): how many, for each input model; `0` for all of them.
- **Error if the number differs** (default on): it is an error if the best models found are not exactly that number. If there are more than those asked, there is no error.
- **Predicate for the cost** (default `__costs__`): empty for no atom with the cost.
- **Decode predicate** (default `__base64__`): the content of its atoms is added to the program.
- **Keep encoded content** (default off): the encoded atoms are also facts of the program.
- **Input as constraints** (default off): each input atom `p` is the constraint `:- not p.` instead of a fact.

Models that are not the best are never in the output. If the time ends before the solver proves that a model is the best, there is an error and no model: increase the limit with **Set Timeout**, or try another algorithm with **Set Optimization Strategy**.
