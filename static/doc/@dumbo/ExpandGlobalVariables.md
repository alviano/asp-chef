The **@dumbo/Expand Global Variables** operation replaces the variables that you choose, in the rules of a program, with their values.

The program is the Base64-encoded text in `__program__` (use **Encode**). The ingredient shows the rules with variables, and a button for each variable: click those to be expanded. With none, the program does not change. The place of the program is taken by the new one, Base64-encoded, too.

**Attention!** It works with exactly one model in input; otherwise the error is `Expecting one model`.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

In the program
```asp
num(1). num(2).
col(r). col(g).
{c(X,C)} :- num(X), col(C).
```
click `X` in **Rule #5**. The last rule becomes
```asp
{c(2,C)} :- num(2), col(C).
{c(1,C)} :- num(1), col(C).
```

Use **Output Encoded Content** to read the result, or **Search Models** with `__program__` as **Decode predicate** to run it.

Only *safe global* variables have a button: those that take their values from an atom in the body, outside of aggregates and conditions. To expand all of them, and the conditions, use **@dumbo/Expand Global and Local Variables**.

#### Options

- **Program** (default `__program__`): the predicate with the program. If there are several atoms, their texts are joined.
- **Herbrand base** (default empty): a predicate with the atoms that give the values, for example made by **@dumbo/Herbrand Base**. If it is empty, they are computed from the program.
- **Clear expanded variables**: no variable is expanded.

The choice is linked to the text of the rules: if you change a rule, choose its variables again.

#### When to use it

- To see how a rule is instantiated for some of its variables.
- To prepare a program for **@dumbo/Explanation Graph**, so that the graph has the instances instead of the rule.
