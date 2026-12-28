The **Show** operation replaces each model with what is given by the `#show` directives of the recipe.

The atoms of the model are the facts of a small program, together with the directives and rules in the editor. Only what a `#show` directive mentions is in the output: **with no directives, the output is an empty model**.

Use `#show p/1.` to keep a predicate, and `#show q(X) : p(X,Y), Y > 1.` to give new atoms. Each input model gives one output model.

[Open an example](/example/Show)

§§§§

#### Example

With the input
```asp
person(ann). age(ann,20). person(bob). age(bob,10).
```
the directives
```asp
#show person/1.
#show adult(X) : person(X), age(X,Y), Y >= 18.
```
give
```asp
person(ann).
person(bob).
adult(ann).
```

Rules can be used too, e.g., to count: `#show people(N) : N = #count{X : person(X)}.`

#### Common mistakes

- **Terms in place of atoms.** `#show X : age(_,X).` gives `10` and `20`, which are not atoms: the next ingredients that use them as facts fail with `expected a comparison but got '.'`. Give atoms, as in `#show years(X) : age(_,X).`, or put a **Wrap** after this ingredient.
- **More than one answer set.** With choice rules, only the first one is in the output: use **Search Models**.
- **No answer set.** A constraint that is not satisfied stops the recipe with `NO MODEL: the constraints cannot be all satisfied`.
- **Encoded rules** in `__base64__` are not decoded here, as **Search Models** does.

#### Other operations

- **Select Predicates** keeps predicates by a click, with nothing to write.
- **Search Models** shows everything if there are no `#show` directives, and can give many models.
