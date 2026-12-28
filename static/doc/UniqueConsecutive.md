The **Unique Consecutive** operation removes the models that are equal to the one just before them.

Use it for sequences, to keep only the changes: from `a`, `a`, `b`, `a` it gives `a`, `b`, `a`. To remove all the repetitions, use **Unique**.

Models are compared as lists: put a **Sort Canonical** before this ingredient, unless the order of atoms matters. **Excluded predicates** (none by default), as the one with the time, are ignored in the comparison, but are kept in the output.

[Open an example](/example/UniqueConsecutive)

§§§§

#### Example

With `time` in **Excluded predicates**, the sequence
```asp
time(1). light(red).
§
time(2). light(red).
§
time(3). light(green).
§
time(4). light(red).
```
becomes
```asp
time(1). light(red).
§
time(3). light(green).
§
time(4). light(red).
```
The first model of each group is kept, so `time` tells when the light changed. Without the excluded predicate, all the models are different and nothing is removed.
