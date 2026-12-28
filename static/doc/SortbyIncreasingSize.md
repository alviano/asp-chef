The **Sort by Increasing Size** operation sorts the models by their number of atoms: those with fewer atoms come first.

All the atoms count: use **Select Predicates** or **Show** before this ingredient to count only those that matter. Models with the same size keep their order.

With a **Select Model** after it, it is a way to find a solution with the fewest elements.

[Open an example](/example/SortbyIncreasingSize)

§§§§

#### Example

```asp
a. b. c.
§
a.
§
b. c.
```
becomes
```asp
a.
§
b.
c.
§
a.
b.
c.
```

#### All the models are needed

The first model is the smallest of those in input: in **Search Models**, set the number of models to 0, or a better one can be missing. They can be too many: **Optimize**, with `#minimize{1,X : chosen(X)}.`, finds the best ones without computing the others.

For the opposite order, use **Sort by Decreasing Size**.
