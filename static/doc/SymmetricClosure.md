The **Symmetric Closure** operation adds to each model the rules for the symmetric closure of a binary predicate: each pair is taken in both directions.

Set **Input predicate** to the binary predicate that you have, and **Closure predicate** to the one to define: the default names are placeholders.

**Only the rules are added**, encoded in Base64 in the predicate `__base64__` (**Encode predicate**): put **Search Models** after this ingredient to obtain the atoms. It decodes `__base64__` by default; if you change the predicate here, change it there too.

[Open an example](/example/SymmetricClosure)

§§§§

#### Example

With **Input predicate** `border` and **Closure predicate** `neighbour`, the encoded rules are
```asp
neighbour(X,Y) :- border(X,Y).
neighbour(Y,X) :- border(X,Y).
```
For the input
```asp
border(italy,france). border(france,spain).
```
a **Search Models** with the only rule `#show neighbour/2.` gives
```asp
neighbour(italy,france).
neighbour(france,spain).
neighbour(france,italy).
neighbour(spain,france).
```

#### When to use it

When the data has each pair once, but the relation goes both ways: borders, friends, roads, edges of an undirected graph.

- The two predicates can be the same: with `border` in both the fields, the missing atoms are added to `border`.
- To know what is connected in more steps, add a **Transitive Closure** whose input predicate is the closure predicate of this ingredient.

**Union**, **Intersection** and **Optimize** decode the rules, too.
