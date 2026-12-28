The **@dumbo/Expand Global and Local Variables** operation replaces the variables of a program with their values, so that you can read the instances of its rules.

The program is the Base64-encoded text in `__program__` (use **Encode**), and must have also the facts that give values to the variables. Its place is taken by the new program, Base64-encoded, too: use **Output Encoded Content** to read it.

To expand only some variables, use **@dumbo/Expand Global Variables**.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

The program
```asp
day(1..2). shop(a). shop(b).
open(a,1). open(a,2). open(b,1).
always(S) :- shop(S), open(S,D) : day(D).
```
becomes
```asp
day(1..2).
shop(a).
shop(b).
open(a,1).
open(a,2).
open(b,1).
always(b) :- shop(b), open(b,2); open(b,1).
always(a) :- shop(a), open(a,2); open(a,1).
```

`S` is a *global* variable: it gives a rule for each shop. `D` is *local* to the condition `open(S,D) : day(D)`: it gives the list of atoms in the body.
In an aggregate only the global variables are replaced: with `#count{Y : edge(X,Y)} > 1` in the body, `X` gets its values, and `Y` stays.

#### Notes

- The values are those of the atoms that can be true: the atoms in input are not used, if they are not in the program.
- The size can explode: a rule with 3 variables and 100 values each has up to a million instances.
- **Program** (default `__program__`) is the predicate of the program. If there are several atoms, their texts are joined. The other atoms are forwarded.
