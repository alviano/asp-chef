The **@dumbo/Expand Templates** operation replaces, in a program, the templates that it applies with their rules.

A template is a ready-made piece of program, whose predicates can be renamed:
```asp
__apply_template__("@dumbo/reachable nodes", (link, edge)).
```
The program is the Base64-encoded text in `__program__`; the new program takes its place. To run it, add **Search Models** with `__program__` as **Decode predicate**.

The templates are those of `@dumbo` (see **@dumbo/Template Documentation**), and yours. **@dumbo/Apply Template Helper** writes the line for you.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example: all the paths of a graph

`@dumbo/all simple directed paths` reads `node/1`, `link/2` and `max_length/1`, and gives `path/1` and `in_path/2`.

1. The input is the graph:
   ```asp
   vertex(1). vertex(2). vertex(3). vertex(4).
   edge(1,2). edge(1,3).
   edge(2,1). edge(2,3).
   edge(3,4).
   edge(4,1).
   ```
2. **Search Models** adds the maximum length, and the template with the names of our predicates (`max_length` is not renamed, so it is not mentioned):
   ```asp
   max_length(N) :- N = #count{X : vertex(X)}.
   __apply_template__("@dumbo/all simple directed paths", (node, vertex), (link, edge)).
   ```
3. **Encode Input**, with `__program__` as **Predicate**, makes a program of all these atoms.
4. **@dumbo/Expand Templates** adds the rules of the template.
5. **Search Models**, with no rules and `__program__` as **Decode predicate**, runs them.

The output has 22 paths, from the last node to the first. For example, this is the path 1, 2, 3, 4:
```asp
path((4,(3,(2,(1,nil))))).
```
The auxiliary predicates of the template have a long name that starts with `__`: hide them with **Select Predicates**.

#### Your templates

A template starts with its name and ends with `__end__`:
```asp
__template__("twice").
double(2*X) :- value(X).
__end__.
```
Write it in the program itself, or in another **Encode** ingredient with its own predicate, for example `__lib__`: this is the **Templates Library**.
Then
```asp
__apply_template__("twice", (value, num), (double, even)).
num(1). num(4).
```
becomes
```asp
even((2*X)) :- num(X).
num(1).
num(4).
```

#### Options

- **Templates Library** (default empty): a predicate whose atoms have your templates, Base64-encoded. These atoms are forwarded.
- **Program** (default `__program__`): the predicate with the program. If there are several atoms, their texts are joined.
