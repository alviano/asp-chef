The **Input Intersection** operation gives a single model, with the atoms that are in all the models in input.

If the models are all the solutions of a problem, it tells what cannot change.

It compares the models that you already have. To know what is true in every answer set of a program, **Intersection** is faster: it does not need all of them. With no models in input, the recipe stops with the error `NO MODEL`.

[Open an example](/example/InputIntersection)

§§§§

#### Example

When is everybody free? With a model for each person,
```asp
free(monday,9). free(monday,15). free(friday,11).
§
free(monday,15). free(friday,11).
§
free(monday,9). free(friday,11).
```
the output is
```asp
free(friday,11).
```

If nothing is common to all the models, the output is an empty model.

#### Common mistakes

- **Search Models** gives one model by default, and its intersection is the model itself: set the number of models to 0 to have them all.
- Atoms are compared with all their arguments: remove times and identifiers first, with **Project Argument** or **Show**.

#### Other operations

- **Input Union** gives the atoms that are in at least one model.
- **Merge** allows rules as "in at least half of the models".
