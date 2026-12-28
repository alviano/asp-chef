The **Sort Models Canonically** operation sorts the models by their text.

The atoms inside each model are not sorted: put a **Sort Canonical** before this ingredient to have an order that depends only on what the models contain.

**Excluded predicates** (none by default) are ignored in the comparison, but are kept in the output. The order is that of texts: a model with `p(10)` comes before one with `p(2)`.

§§§§

#### Example

```asp
colour(red). size(2).
§
colour(blue). size(3).
§
colour(blue). size(10).
```
becomes
```asp
colour(blue).
size(10).
§
colour(blue).
size(3).
§
colour(red).
size(2).
```
With `colour` in **Excluded predicates**, the order is `size(10)`, `size(2)`, `size(3)`.

#### When to use it

- To have the solutions always in the same order: the one in which clingo finds them can change with the program and its options.
- To put equal models one after the other.

To sort by the number of atoms, use **Sort by Increasing Size** or **Sort by Decreasing Size**. Models that are equal in the comparison keep their order.
