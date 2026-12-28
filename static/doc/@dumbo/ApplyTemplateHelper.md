The **@dumbo/Apply Template Helper** operation writes for you the line that applies a template, a ready-made piece of ASP program.

Choose a template from the list, and give your names to its predicates under **Predicate mapping**: a predicate without a new name keeps its own. The line is added to each model, Base64-encoded in `__program__` (**Output Predicate**).

The line alone does nothing: put **@dumbo/Expand Templates** below, to have the rules, and then **Search Models** with `__program__` as **Decode predicate**.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef.

§§§§

#### Example

To make a graph symmetric, choose `@dumbo/symmetric closure`, with `relation/2` renamed to `edge` and `closure/2` to `link`. The ingredient shows the line, and has a button to copy it:
```asp
__apply_template__("@dumbo/symmetric closure",
    (closure(2), link),
    (relation(2), edge)
).
```

With **@dumbo/Expand Templates** and **Search Models** below, the input
```asp
edge(a,b). edge(b,c).
```
gives
```asp
edge(a,b).
edge(b,c).
link(a,b).
link(b,c).
link(b,a).
link(c,b).
```

You can also paste the line in an **Encode** ingredient, together with your rules, and remove the helper.

#### Options

- **Templates Library** (default empty): a predicate whose atoms have your own templates, Base64-encoded. They are listed after those of `@dumbo`. Give the same predicate to **@dumbo/Expand Templates**, which also explains how to write them.
- **Output Predicate** (default `__program__`): if it is empty, or if no template is chosen, nothing is added.
- **Remove predicates not in the template**: cleans the mapping after you choose another template. The predicates of the previous one stay there until you click it.

To read what the templates do, use **@dumbo/Template Documentation**.
