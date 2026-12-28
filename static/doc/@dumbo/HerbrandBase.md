The **@dumbo/Herbrand Base** operation computes the atoms of a program that can be true.

The program is the Base64-encoded text in `__program__` (use **Encode**). The atoms are written as facts in one text, Base64-encoded in `__herbrand_base__`: use **Extract Facts** or **Output Encoded Content** to read it.

**Attention!** The atom of the program is removed: turn on **Echo** if an ingredient below needs it, as **@dumbo/Explanation Graph**.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

The program
```asp
a :- not b.
b :- not a.
c(X) :- a, X = 1..2.
d :- e.
```
gives
```asp
a.
b.
c(1).
c(2).
```

The negative literals are ignored, so `a` and `b` are both there, even if no answer set has both. `d` and `e` are not there: no rule can make `e` true.

To have also atoms like `d` and `e`, add **@dumbo/To Zero Simplification Version** above, with `e.` among its extra atoms. In this case the result has also the atom `__false__`.

#### Options

- **Program** (default `__program__`): the predicate with the program. If there are several atoms, their texts are joined. The atoms in input are not used, if they are not in the program.
- **Echo** (default off): keeps the atoms of the program in the output.
- **Result** (default `__herbrand_base__`): the predicate of the result.

#### When to use it

- As input of **@dumbo/Explanation Graph** and **@dumbo/Expand Global Variables**.
- To check a program: if an atom is not there, no answer set can have it.
