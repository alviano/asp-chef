The **Reverse Models** operation reverses the order of the models: the last one becomes the first.

The atoms of each model, and their order, are not changed. To take the last model, put a **Select Model** with 1 after this ingredient.

§§§§

#### Example

```asp
a(1). b(1).
§
a(2). b(2).
```
becomes
```asp
a(2).
b(2).
§
a(1).
b(1).
```

After **Sort Models Canonically**, it gives the descending order. For the order by size, use **Sort by Decreasing Size**.
