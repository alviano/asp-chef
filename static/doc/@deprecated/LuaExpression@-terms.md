**Deprecated**: its functions need no ingredient any more. Remove it, unless you changed its options. Recipes that have this operation still work.

The **@deprecated/Lua Expression @-terms** operation adds `@expr(...)` and `@exprf(...)` to each model, for the rules below. Now every program that calls them has them.

They are in the documentation of **Lua @-terms**, under *Ready-made functions*.

§§§§

#### Options

- **Predicate** (default `__base64__`): the predicate of the encoded functions. If you change it, change also the **Decode predicate** of the ingredients that use them.
- **Prefix** (default `expr`): the start of the names. With `calc`, they are `@calc`, `@calcf`, `@calc_string` and `@calcf_string`. Only the names with the default prefix need no ingredient.

#### Recipes of version 1

In version 1 of ASP Chef decimals were given as `real("21.5")`. They are still accepted, and give results of the same kind: `@expr(real("21.5"), "/2")` is `real("10.75")`. Rules cannot compare or sum them.
