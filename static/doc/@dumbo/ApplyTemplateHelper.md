The **@dumbo/Apply Template Helper** operation writes for you the line that applies a template, a ready-made piece of ASP program.

Choose a template from the list, and give your names to its predicates under **Predicate mapping**: a predicate without a new name keeps its own. The line is added to each model, Base64-encoded in `__program__` (**Output Predicate**).

Below, **Search Models** with `__program__` as **Decode predicate** runs it, with your rules. To see the rules of the template, put **@dumbo/Expand Templates** in between.

§§§§

#### Example

To make a graph symmetric, choose `@dumbo/symmetric closure`, with `relation/2` renamed to `edge` and `closure/2` to `link`. The ingredient shows the line, and has a button to copy it:
```asp
__apply_template__("@dumbo/symmetric closure",
    (closure(2), link),
    (relation(2), edge)
).
```

With **Search Models** below, and `__program__` as its **Decode predicate**, the input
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

You can also paste the line in **Search Models**, together with your rules, and remove the helper.

#### Options

- **Templates Library** (default empty): a predicate whose atoms have your own templates, Base64-encoded. They are listed after those of `@dumbo`. **Search Models** needs them, too: use `__program__` also for them, or give their predicate to **@dumbo/Expand Templates**, which also explains how to write them.
- **Output Predicate** (default `__program__`): if it is empty, or if no template is chosen, nothing is added.
- **Remove predicates not in the template**: cleans the mapping after you choose another template. The predicates of the previous one stay there until you click it.

To read what the templates do, use **@dumbo/Template Documentation**.
