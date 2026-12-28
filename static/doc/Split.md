The **Split** operation divides a model into many: one for each `__model__(INDEX)`, with the atoms of `__model__(INDEX, ATOM)`.

It is the inverse of **Merge**, but it works with any index: by rules that give `__model__(red)` and `__model__(red, player(ann))`, you have a model for each team.

All the other atoms are dropped, and **an index without its atom `__model__(INDEX)` gives no model**. The order of the models can change. The name `__model__` can be changed.

[Open an example](/example/Split)

§§§§

#### Example

To have a model for each team, from
```asp
plays(alice,red). plays(bob,blue). plays(carla,red).
```
use a **Search Models** with
```asp
__model__(T) :- plays(_,T).
__model__(T, player(P)) :- plays(P,T).
```
Then **Split** gives two models, in this or in the other order:
```asp
player(bob).
§
player(alice).
player(carla).
```

#### Details

- An index with no atoms gives an empty model.
- If there is no atom `__model__(INDEX)` at all, the model disappears, without an error.
- The index is not in the output: if you need it, add it as an atom, e.g., `__model__(T, team(T)) :- plays(_,T).`
- If there are many models in input, each of them is split on its own.
- To sort the models, put **Sort Canonical** and **Sort Models Canonically** after this ingredient.
