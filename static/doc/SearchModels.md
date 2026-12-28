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

#### Times and differences

With `&diff`, the solver finds the value of variables that are not atoms, for example the start of each task. The program does not list the possible values, so it stays small also with large numbers:
```asp
&diff{ 0 - start(T) } <= 0 :- task(T, D).
&diff{ start(T) - start(S) } <= -D :- before(T, S), task(T, D).
```
The first rule says `0 - start(T) <= 0`, that is, no task starts before 0; the second one that `S` starts at least `D` after `T`. A constraint is always a difference of two terms, or of a term and 0, compared with a number by `<=`, `<`, `>=`, `>`, `=` or `!=`. It can be the head of a rule, or be in the body.

With input `task(a,3). task(b,1.5). before(a,b).` the output also has `__value__(start(a),0.0). __value__(start(b),3.0).`

- The values are the smallest ones, and always in the output: `#show` does not hide them. With `&show{ end; start/1 }` only the values of these variables are there, and with `&show{ }` none. The rules of the same program cannot read them: read `__value__(X,V)` in an ingredient below.
- The values of an ingredient above are facts like others, and stay in the output: remove them before asking for new ones, e.g., with **Select Predicates**.
- If one of the numbers of the constraints is a decimal, all the values are decimals, with as many digits as the most precise number: with `1.5`, times go by 0.1, and `< 1.5` is `<= 1.4`. The calculation is exact.
- For the shortest total time, use **Optimize** with a variable that is after all the tasks: `&diff{ start(T) - end } <= -D :- task(T,D). &minimize{ end }.` It can be only one variable, and there cannot be also `#minimize` or weak constraints: for these, add `__theory__(clingcon).`, with integers only.
- In the body, a constraint is something that can be true or false: `late(T) :- &diff{ start(T) - 0 } >= 2, task(T,D).` The solver tries both, also when it is not needed, so there are more models: `T` is late in some of them, and starts before 2 in the others.
- **Union** and **Intersection** use the constraints, but have no values, as each model has its own.
- `__theory__(dl, "--propagate=full").` gives an option to the solver, clingo-dl.

It is downloaded the first time that a program needs it. The templates of `@dumbo` whose names start with `@dumbo/dl` use it.

[Open an example](/example/TimesofTasks)

#### Sums of integer variables

With `&sum`, a constraint can have more variables, each multiplied by a number. The solver, here clingcon, gives an integer to each of them:
```asp
&dom{ 0..M } = made(P) :- product(P, M).
&sum{ H*made(P) : hours(P, H) } <= T :- time(T).
```
The first rule says that `made(P)` is from 0 to `M`; the second one that the hours needed by all the products are at most `T`. With input `product(chair,9). product(table,9). hours(chair,2). hours(table,5). time(6).` one of the models has `__value__(made(chair),3). __value__(made(table),0).`

- Each assignment of the variables is another model, and there can be many: give a small domain to each variable with `&dom`, and do not ask for all the models if you do not need them. A variable without a domain goes from about minus one billion to one billion.
- All the elements of a sum count, also equal ones: `&sum{ x; x } = 2` is `2*x = 2`.
- Only integers: a decimal is an error. Multiply all the constraint: `&sum{ 3*x } <= 7` instead of `&sum{ 1.5*x } <= 3.5`.
- `&distinct{ place(X) : item(X) }` gives a different value to each variable. `&disjoint{ start(T)@D : task(T,D) }` says that tasks, each with its duration, do not overlap: it is faster than choosing their order with rules.
- `&minimize{ x; 2*y }` and `&maximize{ ... }` say what is best, for **Optimize**. They can be used with `#minimize` and weak constraints.
- The values are always in the output, but if there is `&show{ x; made/1 }`: then, only those of these variables.
- `&diff` can be used together with these. Alone, or with `&show` and `&minimize` for one variable, it is solved by clingo-dl as said above: it gives only the smallest values, and not a model for each assignment.
- `__theory__(clingcon, "--propagate-hall").` gives an option to the solver.

The templates of `@dumbo` whose names start with `@dumbo/csp` use it. Those for clingo-lpx (`@dumbo/lpx`) are not supported yet.

[Open an example](/example/ProductionPlan)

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
