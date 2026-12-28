The **@dumbo/Explanation Graph** operation explains why some atoms are true or false in an answer set, with a graph to open in the browser.

Each model in input must have:
- `__program__` and `__herbrand_base__`: the program, and its atoms from **@dumbo/Herbrand Base**, both Base64-encoded;
- `__answer_set__(ATOM)`: one fact for each true atom;
- `__query__(ATOM)`: the atoms to be explained.

The address of the graph is added in `__url__`, Base64-encoded: put **Open URLs** below. The details show the ingredients to use.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

Why can Sam not fly?
```asp
bird(tweety). bird(sam). penguin(sam).
fly(X) :- bird(X), not penguin(X).
```

1. **Search Models** with the program above finds the answer set.
2. **Wrap** with `__answer_set__` as predicate.
3. **Encode** with the same program, and `__program__` as **Predicate**. It is after **Wrap**, or the program would be wrapped, too.
4. **@dumbo/Herbrand Base** with **Echo** on. Without **Echo** the program is lost, and the error is `Program cannot be empty`.
5. **Search Models** with the query: `__query__(fly(sam)).`
6. **@dumbo/Explanation Graph**.
7. **Open URLs**, to open the graph.

In the graph each node is an atom, with the kind of reason, and the links lead to what it depends on: `fly(sam)` has a *lack of support*, because of `penguin(sam)`. The link has the rule that connects them.

#### Options

- **Program** (default `__program__`), **Answer set** (`__answer_set__`), **Herbrand base** (`__herbrand_base__`), **Query** (`__query__`): the predicates in input. All their atoms are kept in the output.
- **URL (result)** (default `__url__`): the predicate of the address.
- **As Forest** (default off): a tree for each atom of the query, instead of one graph.
- **PUS Program** (default empty): for experts. If given, the output has also `PREDICATE(INDEX, PROGRAM)` for four programs used to find the explanation, Base64-encoded and numbered from 0: the parts of the program that can be used, the program itself, the parts that are needed, and the program with only these parts.

#### Notes

- The program must not have `#show`: the answer set must have all the true atoms.
- The graph is in the address, and is shown by the site `xasp-navigator.alviano.net`.
- To see the instances of a rule in the graph, expand its variables first with **@dumbo/Expand Global Variables**.
