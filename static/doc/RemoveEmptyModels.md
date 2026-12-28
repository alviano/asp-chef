The **Remove Empty Models** operation drops the models without atoms.

**Excluded predicates** (none by default) are not counted: a model that has only atoms of these predicates is empty, and is dropped with them. The models that remain are not changed.

If all the models are dropped, the next ingredients have no input, and give nothing.

[Open an example](/example/RemoveEmptyModels)

§§§§

#### Example

With `day` in **Excluded predicates**, the models
```asp
day(monday). task(paint).
§
day(tuesday).
```
become
```asp
day(monday).
task(paint).
```

#### When to use it

- After **Filter**, **Select Predicates**, **Show** or **Split**, which can leave empty models.
- Before a chart or a table, to have a drawing only for the models with some data.

No models and an empty model are different: from an empty model, **Search Models** computes the answer sets of its rules; from no models, it computes nothing. To start again from an empty model, use **Clear**.
