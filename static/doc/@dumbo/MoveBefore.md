The **@dumbo/Move Before** operation moves to the top of a program the rules that contain some atoms.

The program is the Base64-encoded text in `__program__` (use **Encode**); the reordered program takes its place. Write the atoms in **Patterns** as facts, with variables where any value is good: `edge(X,Y).`

A rule is moved if one of its atoms matches a pattern, **in the head or in the body**. The rules that are moved, and the others, stay in their order.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

With the pattern `edge(X,Y).`, the program
```asp
reach(X) :- start(X).
reach(Y) :- reach(X), edge(X,Y).
start(a).
edge(a,b).
edge(b,c).
```
becomes
```asp
reach(Y) :- reach(X), edge(X,Y).
edge(a,b).
edge(b,c).
reach(X) :- start(X).
start(a).
```

The second rule is moved, too, because `edge(X,Y)` is in its body.

#### Notes

- The order of the rules does not change the answer sets. It changes how the program reads, and can change the explanation given by **@dumbo/Explanation Graph**.
- The order of the patterns does not matter.
- **Program** (default `__program__`) is the predicate of the program. If there are several atoms, their texts are joined. The other atoms are forwarded.
