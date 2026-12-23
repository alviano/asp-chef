The **@dumbo/Move Before** operation can be used to reorder the program stored in `__program__`.

One or more _atom patterns_ can be specified. (Each atom pattern is terminated by a dot, as for facts, but may contain variables.) Rules matching (i.e., relaxed unifying with) any given pattern are moved up in the program.

§§§§

This operation reorders the rules of an ASP program; it does not change the recipe.

#### How it works

For each input model, the program is decoded from the (Base64-encoded) atoms of predicate `__program__` (the predicate can be changed in the **Program** field), and sent to the Dumbo server together with the **Patterns**.
The server moves the rules matching any of the patterns before the other rules, and returns the reordered program.
The atoms of `__program__` are replaced by the new program (Base64-encoded); the other atoms of the model are forwarded unchanged.

#### Example

With the patterns

```
edge(X,Y).
```

the rules defining `edge/2` are moved at the beginning of the program.

#### Use Cases

*   **Readability**: Putting the definitions of the main predicates at the beginning of a long or generated program (e.g., after template expansion).
*   **Preparation for other operations**: Some processing steps (and humans) work better if the rules of interest come first.

#### Technical Note

The operation requires a Dumbo server: the request is sent to `<server URL>/dumbo/move-before/`, where the server URL is the one in the **Server** field of the **Options** dialog of ASP Chef (`http://localhost:8000` by default).
