The **Search Models** operation replaces each input model with the stable models (answer sets) of an ASP program that uses it.

The program is made of the rules in the editor, the atoms of the model as facts, and the content of the encoded atoms (`__base64__`), as those of **Encode** or **GitHub**.

By default it finds one model, and it is an error if there is none. For all the models, set **Models to find** to `0` and turn off **Error if the number differs** (`raises: false`). To keep only some predicates in the output, use `#show`. Weak constraints are ignored here: use **Optimize**.

[Open an example](/example/SearchModels)

§§§§

#### Input and output

With input `p(1).` and the rules
```asp
1 { x(1..2) } 1.
y(X+N) :- x(X), p(N).
```
all the models are
```asp
p(1). x(2). y(3).
§
p(1). x(1). y(2).
```
The symbol `§` separates models. The atoms of the input are in the output, too: `#show y/1.` leaves only those of `y/1`.

Each input model is solved on its own: 2 input models with 3 stable models each give 6 models. An input model without stable models gives nothing.

#### Options

- **Models to find** (default `1`): how many models, for each input model; `0` for all of them.
- **Error if the number differs** (default on): it is an error if the models found are not exactly that number. With `0` and this option on, the program must have no models.
- **Decode predicate** (default `__base64__`): the content of its atoms is added to the program, as rules.
- **Keep encoded content** (default off): the encoded atoms are also facts of the program, so they are in the output.
- **Input as constraints** (default off): each input atom `p` is the constraint `:- not p.` instead of a fact. The rules must derive it: use it to complete, or to check, a partial solution.

For example, with **Input as constraints**, input `in(b).` and the rule `1 { in(a;b;c) } 1.`, the only model is `in(b).`

#### Numbers

- Decimals are numbers: with `p(1.5).`, the rule `q(X*2) :- p(X).` gives `q(3.0).`
- The division of integers rounds down: `7/2` is `3`, and `-7/2` is `-4`.
- To say that there is no atom with some argument, write `not p(*)`.

#### Templates

A program can apply a template of `@dumbo`, that is, ready-made rules with your names for their predicates:
```asp
__apply_template__("@dumbo/transitive closure", (relation, link), (closure, reach)).
```
With input `link(1,2). link(2,3).` the output also has `reach(1,2). reach(2,3). reach(1,3).`

A template acts only on the program where it is written, not on the ingredients below:

| Written in | Applied to |
|---|---|
| the rules of an ingredient | that ingredient only |
| the input | the input only, before the first ingredient |
| **Encode** | each ingredient that decodes it |

So a `reach/2` computed here does not change if an ingredient below adds a `link/2`. To define a template once and use it in many ingredients, write its `__template__` in **Encode**. Each `__apply_template__` must be a fact: it cannot be in a choice, or have a body.

**@dumbo/Template Documentation** has the list of the templates, and the documentation of **@dumbo/Expand Templates** says how to write yours.

#### Strings and functions

Some functions are always there, for what is hard to write in rules:
```asp
email(@string_lower(@string_concat(N, "@example.org"))) :- person(N).
side(@expr("math.sqrt(", A, ")")) :- area(A).
```
With `person("Ann"). area(2).` they give `email("ann@example.org").` and `side(1.4142135623731).` The documentation of **Lua @-terms** has the list, and says how to write your own.

#### Errors

- `Expecting 1 models, found 0`: the constraints cannot be all satisfied. Turn off **Error if the number differs** if this is a possible answer.
- `Expecting 0 models, found 2`: you want all the models, so turn off **Error if the number differs**.
- `TIMEOUT 5 seconds`: add **Set Timeout** above this ingredient, or make the program smaller.
- Errors of syntax show the line and the column.
- Atoms are missing, but there is no error: look for typing mistakes in the names of the predicates. A predicate that has no rule and no fact is not reported.

#### Other operations

- **Optimize**: only the best models, by weak constraints, `#minimize` or `#maximize`.
- **Union** and **Intersection**: the atoms in some model, or in all of them, without listing the models.
- **Set Configuration**: other settings of the solver, for hard programs.
