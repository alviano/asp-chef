The **Transitive Closure** operation adds to each model the rules for the transitive closure of a binary predicate: who is connected to whom, in one or more steps.

Set **Input predicate** to the binary predicate that you have, and **Closure predicate** to the one to define: the default names are placeholders.

**Only the rules are added**, encoded in Base64 in the predicate `__base64__` (**Encode predicate**): put **Search Models** after this ingredient to obtain the atoms. It decodes `__base64__` by default; if you change the predicate here, change it there too.

[Open an example](/example/TransitiveClosure)

§§§§

#### Example

With **Input predicate** `parent` and **Closure predicate** `ancestor`, the encoded rules are
```asp
ancestor(X,Y) :- parent(X,Y).
ancestor(X,Z) :- ancestor(X,Y); parent(Y,Z).
```
For the input
```asp
parent(anna,bruno). parent(bruno,carla). parent(carla,dario).
```
a **Search Models** with the only rule `#show ancestor/2.` gives
```asp
ancestor(anna,bruno).
ancestor(bruno,carla).
ancestor(carla,dario).
ancestor(anna,carla).
ancestor(bruno,dario).
ancestor(anna,dario).
```

#### When to use it

For everything that is reached in one or more steps: ancestors in a family, managers in a company, places connected by a road, tasks that must be done before another one.

- The closure is not reflexive: `ancestor(anna,anna)` is given only if there is a cycle. To find cycles, add `cycle(X) :- ancestor(X,X).` to **Search Models**.
- Links are followed in one direction. For roads that go both ways, use **Symmetric Closure** first, and the closure predicate of that ingredient as the input predicate here: both programs are decoded by the same **Search Models**.
- The number of atoms can grow as the square of the number of elements.

**Union**, **Intersection** and **Optimize** decode the rules, too.
