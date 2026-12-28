The **@dumbo/To Zero Simplification Version** operation rewrites a program so that clingo keeps all its rules and atoms, also those that it would simplify.

The program is the Base64-encoded text in `__program__` (use **Encode**); the new program takes its place. The answer sets are the same. The rules use a new atom `__false__`, always false: the program must not have it already.

List in **Extra atoms** the atoms without rules that you want to keep.

It is a step for tools that study a program, as **@dumbo/Herbrand Base** and **@dumbo/Explanation Graph**. To solve a program it is useless, and slower.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

With `e.` as extra atom, the program
```asp
a :- not b.
b :- not a.
c(X) :- a, X = 1..2.
d :- e.
```
becomes
```asp
__false__ |
a :- not b.
__false__ |
b :- not a.
__false__ |
c(X) :- a, X = 1..2.
__false__ |
d :- e.
{e} :- __false__.
{__false__}.
:- __false__.
```

For the grounder `__false__` could be true, so no head is certain and `e` is possible: nothing can be simplified. The last constraint makes `__false__` false in each answer set.

#### Options

- **Program** (default `__program__`): the predicate with the program. If there are several atoms, their texts are joined. The other atoms are forwarded.
- **Extra atoms** (default empty): a predicate in input, whose argument is an atom to keep, as in `extra(p(1)).` These atoms are removed, unless **Echo** is on (default off).
- the field below it (default empty): more atoms to keep, written as facts without variables: `p(1). q(a,b).`

#### When to use it

The grounder removes a rule when its body can never be true, and an atom when it is certainly true or false. If you look for the reason why an atom is false, or a program has no answer set, you need also these rules.
