The **Union** operation replaces each input model with one model: the atoms that are true in at least one stable model of a program (its _brave consequences_).

The program is made of the rules in the editor, the atoms of the model as facts, and the content of the encoded atoms (`__base64__`).

Use it to ask what is possible: who can win, which seats a guest can have. It does not list the models, so it is fast also when they are too many. A program without models is an error.

[Open an example](/example/Union)

§§§§

#### Input and output

With input `a. b.` and the rules
```asp
{ c }.
d :- a.
```
the stable models are `a. b. d.` and `a. b. c. d.`, so the output is
```asp
a. b. c. d.
```
**Intersection** gives `a. b. d.` instead.

The atoms of the output can come from different models: with `1 { a; b } 1.` the output is `a. b.`, but no model has both.

#### Options

- **Decode predicate** (default `__base64__`): the content of its atoms is added to the program.
- **Keep encoded content** (default off): the encoded atoms are also facts of the program, so they are in the output.

#### Notes

- If the program has weak constraints, only its best models count.
- Choose the atoms of the output with `#show p/1.` Terms shown with a condition, as `#show f(X) : p(X).`, can be missing: write a rule for them.
- `NO MODEL: the constraints cannot be all satisfied` means that the program has no stable models.
- **Input Union** has no rules: it is for the atoms of the models that are already in the recipe.
