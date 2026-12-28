The **Unique** operation removes the models that are equal to a previous one.

Models are compared as lists: the same atoms in a different order are a different model. **Put a Sort Canonical before this ingredient**, unless the order matters.

**Excluded predicates** are ignored in the comparison (none by default), but are kept in the output: among the models that differ only for them, the first one is kept.

[Open an example](/example/Unique)

§§§§

#### Example

From
```asp
b. a.
§
c.
§
a. b.
```
a **Sort Canonical** and this ingredient give
```asp
a.
b.
§
c.
```
Without **Sort Canonical**, all the three models are kept.

#### When models are repeated

Often after an ingredient that removes something from the models: a search gives different solutions, but they are equal in the predicates that you keep with **Select Predicates** or **Show**.

#### Excluded predicates

If `cost` is excluded, the second of these models is removed, also if its cost is lower:
```asp
team(ann). cost(20).
§
team(ann). cost(10).
```
Sort the models first, if you want to choose which one is kept.

#### Other operations

**Unique Consecutive** compares each model only with the one just before it, to keep the changes in a sequence.
