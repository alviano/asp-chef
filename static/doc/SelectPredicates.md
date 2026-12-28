The **Select Predicates** operation keeps the atoms of the selected predicates, and drops all the others.

The predicates found in the input are listed: click one to include or exclude it. A predicate seen for the first time is excluded, so a new ingredient gives empty models until you select something. A predicate that is not in the input can be added by name.

Predicates are selected by name only: `p` stands for `p/1`, `p/2`..., and also for the negated atoms `-p(1)`.

[Open an example](/example/SelectPredicates)

§§§§

#### The list of predicates

- A check marks the predicates in the output, a barred eye those that are dropped.
- A predicate that no longer occurs in the input stays in the list; click **x** beside it to forget it.
- Terms that are not atoms (e.g., the numbers given by `#show X : p(X).`) are listed as `CONSTANTS`. Constants and functions, as `red` and `f(1)`, are read as atoms instead.

#### Example

With the input
```asp
exam(math). at(math,2). at(latin,1). slot(1..2).
```
and only `at` selected, the output is
```asp
at(math,2).
at(latin,1).
```

Models are kept also if they become empty: use **Remove Empty Models** to drop them.

#### Other operations

- **Filter** keeps the atoms whose text matches a regular expression.
- **Show** distinguishes `p/1` from `p/2`, has conditions, and can change the atoms.
