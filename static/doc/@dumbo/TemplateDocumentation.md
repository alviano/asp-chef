The **@dumbo/Template Documentation** operation shows the documentation of the templates of `@dumbo`, ready-made pieces of ASP programs.

Write part of a name in the filter to see only some templates. **Show Rules** shows also their rules.

If **Output predicate** is not empty, each model receives a fact for each template found, with its documentation (Base64-encoded): for example, to give it to **@LLMs/Chat Completion**.

To use a template, see **@dumbo/Expand Templates**.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### What is there

- graphs: reachable nodes, all simple paths, connected graph, cycle detection, spanning tree, strongly connected components;
- relations: transitive, symmetric, reflexive and equivalence closure, inverse, composition;
- sets: equal sets, subsets, supersets;
- grids and puzzles: generate grid, Latin squares, Sudoku;
- tools: copy a predicate, collect its arguments, debug messages.

For each one, the text says which predicates it uses, and which of them are in input and in output.

#### Options

- **Templates Library** (default empty): a predicate whose atoms have your own templates, Base64-encoded. They are shown after the others, without filter, and are not added to the output.
- **Height** (default 500): the height of the ingredient, in pixels.
- **Show Rules** (default off): the rules are shown, and are also in the facts.
- **Output predicate** (default empty): the predicate of the facts.
- the filter (default empty): a regular expression on the names, which ignores the case.

#### Output

With `reachable` as filter and **Show Rules** on, each model receives one fact, with this text:
````markdown
## @dumbo/reachable nodes

__Predicates:__ `link/2`, `reach/1`, `start/1`

Compute the nodes reached from the node(s) in `start/1`.

Reached nodes are stored in `reach/1`.

#### Template Rules

```
reach(X) :- start(X).
reach(Y) :- reach(X), link(X,Y).
```
````
